/**
 * M101-02：push 裁决共享基座（push-plan-base.ts）契约锁定。
 * 同一组场景矩阵分别驱动 notes 侧（note.put / note.delete）与 docs 侧（doc.put / doc.delete）裁决器，
 * 断言共享不变量一致（回执落库时机、changes 追加、冲突副本、missing 不写回执、幂等）；
 * 并守住模块边界：两侧 planner 只依赖共享基座，互不横向 import。
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { uuidv7 } from '@note/core';
import { makeHarness, newNoteMutation, push, setupOwner, type Harness } from './test/harness.ts';
import { rawGet } from './test/node-d1.ts';

type Auth = { token: string; deviceId: string };
type Mutation = Record<string, unknown>;

const T0 = 1_766_100_000_000;

interface EntityCase {
  kind: 'note' | 'doc';
  table: 'notes' | 'docs';
  prepare(h: Harness, a: Auth): Promise<void>;
  newId(): string;
  put(id: string, baseRev: number, content: string, over?: { mutationId?: string; attachmentIds?: string[] }): Mutation;
  del(id: string, baseRev: number, mutationId?: string): Mutation;
}

function resOf(res: { body: Record<string, unknown> }, i = 0): Record<string, unknown> {
  return (res.body.results as Array<Record<string, unknown>>)[i]!;
}

function count(h: Harness, sql: string, ...args: Array<string | number | null>): number {
  return rawGet<{ n: number }>(h.db, sql, ...args)?.n ?? 0;
}

function noteCase(): EntityCase {
  return {
    kind: 'note',
    table: 'notes',
    async prepare() {},
    newId: uuidv7,
    put: (id, baseRev, content, over = {}) =>
      newNoteMutation(
        { mutationId: over.mutationId ?? uuidv7(), noteId: id, baseRev, editSeq: 2 },
        { content, attachmentIds: over.attachmentIds ?? [] },
      ),
    del: (id, baseRev, mutationId) => ({
      mutationId: mutationId ?? uuidv7(),
      type: 'note.delete',
      noteId: id,
      baseRev,
      editSeq: 3,
      clientAt: T0,
    }),
  };
}

function docCase(): EntityCase {
  const kbId = uuidv7();
  return {
    kind: 'doc',
    table: 'docs',
    async prepare(h, a) {
      const kb = {
        mutationId: uuidv7(),
        type: 'kb.put',
        kbId,
        baseRev: 0,
        editSeq: 1,
        clientAt: T0,
        payload: { title: '契约矩阵知识库', description: '', icon: null, sortOrder: 1024, pinned: false, createdAt: T0, deletedAt: null },
      };
      expect(resOf(await push(h, a.token, a.deviceId, [kb])).status).toBe('applied');
    },
    newId: uuidv7,
    put: (docId, baseRev, content, over = {}) => ({
      mutationId: over.mutationId ?? uuidv7(),
      type: 'doc.put',
      docId,
      baseRev,
      editSeq: 2,
      clientAt: T0,
      payload: {
        kbId,
        parentId: null,
        title: '契约矩阵文档',
        content,
        icon: null,
        sortOrder: 1024,
        pinned: false,
        createdAt: T0,
        deletedAt: null,
        conflictOf: null,
        attachmentIds: over.attachmentIds ?? [],
      },
    }),
    del: (docId, baseRev, mutationId) => ({
      mutationId: mutationId ?? uuidv7(),
      type: 'doc.delete',
      docId,
      baseRev,
      editSeq: 3,
      clientAt: T0,
    }),
  };
}

const SCENARIOS: Array<{ name: string; run: (h: Harness, a: Auth, e: EntityCase) => Promise<void> }> = [
  {
    name: '首次创建 → applied：实体 1 行、changes 1 行、回执 1 行',
    async run(h, a, e) {
      const id = e.newId();
      const m = e.put(id, 0, '第一版');
      expect(resOf(await push(h, a.token, a.deviceId, [m])).status).toBe('applied');
      expect(count(h, `SELECT COUNT(*) AS n FROM ${e.table} WHERE id = ?`, id)).toBe(1);
      expect(count(h, `SELECT COUNT(*) AS n FROM changes WHERE entity_type = ? AND entity_id = ?`, e.kind, id)).toBe(1);
      expect(count(h, `SELECT COUNT(*) AS n FROM mutation_results WHERE mutation_id = ?`, m.mutationId as string)).toBe(1);
    },
  },
  {
    name: '同一 mutationId 重试 → duplicate，不再追 changes 与回执',
    async run(h, a, e) {
      const id = e.newId();
      const mid = uuidv7();
      const m = e.put(id, 0, '重试内容', { mutationId: mid });
      expect(resOf(await push(h, a.token, a.deviceId, [m])).status).toBe('applied');
      expect(resOf(await push(h, a.token, a.deviceId, [m])).status).toBe('duplicate');
      expect(count(h, `SELECT COUNT(*) AS n FROM changes WHERE entity_type = ? AND entity_id = ?`, e.kind, id)).toBe(1);
      expect(count(h, `SELECT COUNT(*) AS n FROM mutation_results WHERE mutation_id = ?`, mid)).toBe(1);
    },
  },
  {
    name: '同批重复 mutationId → 第二条 duplicate，实体与 changes 各 1 行',
    async run(h, a, e) {
      const id = e.newId();
      const mid = uuidv7();
      const m = e.put(id, 0, '同批重复', { mutationId: mid });
      const res = await push(h, a.token, a.deviceId, [m, m]);
      expect((res.body.results as Array<{ status: string }>).map((r) => r.status)).toEqual(['applied', 'duplicate']);
      expect(count(h, `SELECT COUNT(*) AS n FROM ${e.table} WHERE id = ?`, id)).toBe(1);
      expect(count(h, `SELECT COUNT(*) AS n FROM changes WHERE entity_type = ? AND entity_id = ?`, e.kind, id)).toBe(1);
      expect(count(h, `SELECT COUNT(*) AS n FROM mutation_results WHERE mutation_id = ?`, mid)).toBe(1);
    },
  },
  {
    name: 'baseRev 过期且内容不同 → conflict + 1 个冲突副本，回执摘要记 conflictCopyId',
    async run(h, a, e) {
      const id = e.newId();
      expect(resOf(await push(h, a.token, a.deviceId, [e.put(id, 0, '初版')])).status).toBe('applied');
      expect(resOf(await push(h, a.token, a.deviceId, [e.put(id, 1, '第二版')])).status).toBe('applied');
      const stale = e.put(id, 1, '并发分支');
      const r = resOf(await push(h, a.token, a.deviceId, [stale]));
      expect(r.status).toBe('conflict');
      const copyId = (r.conflictCopy as { id?: string } | undefined)?.id;
      expect(copyId).toBeTruthy();
      expect(count(h, `SELECT COUNT(*) AS n FROM ${e.table} WHERE id = ? AND conflict_of = ?`, copyId ?? '', id)).toBe(1);
      const receipt = rawGet<{ response_json: string }>(h.db, 'SELECT response_json FROM mutation_results WHERE mutation_id = ?', stale.mutationId as string);
      expect(receipt).toBeDefined();
      expect(JSON.parse(receipt!.response_json)).toMatchObject({ status: 'conflict', conflictCopyId: copyId });
    },
  },
  {
    name: '附件尚未上传 → missing，不写回执、不建实体、不追 changes',
    async run(h, a, e) {
      const id = e.newId();
      const m = e.put(id, 0, '带附件', { attachmentIds: [uuidv7()] });
      const r = resOf(await push(h, a.token, a.deviceId, [m]));
      expect(r.status).toBe('missing');
      expect((r.missing as string[] | undefined)?.length).toBe(1);
      expect(count(h, `SELECT COUNT(*) AS n FROM ${e.table} WHERE id = ?`, id)).toBe(0);
      expect(count(h, `SELECT COUNT(*) AS n FROM changes WHERE entity_type = ? AND entity_id = ?`, e.kind, id)).toBe(0);
      expect(count(h, `SELECT COUNT(*) AS n FROM mutation_results WHERE mutation_id = ?`, m.mutationId as string)).toBe(0);
    },
  },
  {
    name: '删除不存在的实体 → applied 并写 1 条回执，不追 changes',
    async run(h, a, e) {
      const id = e.newId();
      const m = e.del(id, 1);
      expect(resOf(await push(h, a.token, a.deviceId, [m])).status).toBe('applied');
      expect(count(h, `SELECT COUNT(*) AS n FROM mutation_results WHERE mutation_id = ?`, m.mutationId as string)).toBe(1);
      expect(count(h, `SELECT COUNT(*) AS n FROM changes WHERE entity_type = ? AND entity_id = ?`, e.kind, id)).toBe(0);
    },
  },
  {
    name: '删除已存在实体 → 实体行清空、changes 追加 op=delete 且 rev 递增',
    async run(h, a, e) {
      const id = e.newId();
      expect(resOf(await push(h, a.token, a.deviceId, [e.put(id, 0, '待删除')])).status).toBe('applied');
      expect(resOf(await push(h, a.token, a.deviceId, [e.del(id, 1)])).status).toBe('applied');
      expect(count(h, `SELECT COUNT(*) AS n FROM ${e.table} WHERE id = ?`, id)).toBe(0);
      expect(count(h, `SELECT COUNT(*) AS n FROM changes WHERE entity_type = ? AND entity_id = ? AND op = 'delete' AND rev = 2`, e.kind, id)).toBe(1);
    },
  },
];

describe.each([
  ['note', noteCase],
  ['doc', docCase],
] as const)('M101-02 共享裁决契约矩阵：%s', (_label, makeCase) => {
  for (const scenario of SCENARIOS) {
    it(scenario.name, async () => {
      const h = await makeHarness();
      const a = await setupOwner(h);
      const e = makeCase();
      await e.prepare(h, a);
      await scenario.run(h, a, e);
    });
  }
});

describe('M101-02 planner 模块边界', () => {
  const src = (name: string): string => readFileSync(new URL(`./${name}`, import.meta.url), 'utf8');

  it('notes / docs 两侧 planner 只依赖共享基座，互不横向 import', () => {
    expect(src('push-plan-docs.ts')).not.toMatch(/from '\.\/push-plan-ops/);
    expect(src('push-plan-ops.ts')).not.toMatch(/from '\.\/push-plan-docs/);
    expect(src('push-plan-docs.ts')).toMatch(/from '\.\/push-plan-base\.ts'/);
    expect(src('push-plan-ops.ts')).toMatch(/from '\.\/push-plan-base\.ts'/);
  });

  it('回执与 changes 写语句辅助只定义在共享基座，业务 planner 不再内联', () => {
    expect(src('push-plan-base.ts')).toMatch(/export function recordResult/);
    expect(src('push-plan-base.ts')).toMatch(/export function writeChange/);
    expect(src('push-plan-docs.ts')).not.toMatch(/function recordResult|INSERT INTO mutation_results/);
    expect(src('push-plan-ops.ts')).not.toMatch(/INSERT INTO mutation_results|INSERT INTO changes/);
  });
});