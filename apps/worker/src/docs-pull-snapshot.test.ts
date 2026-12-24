/** M66-02 / ADR-0050：Worker pull 能力协商 + 快照分页 + 512KB 字节预算 */
import { describe, expect, it } from 'vitest';
import { uuidv7 } from '@note/core';
import { makeHarness, newNoteMutation, push, setupOwner, type Harness } from './test/harness.ts';
import { rawGet } from './test/node-d1.ts';

const T0 = 1_766_100_000_000;

function kbMutation(kbId: string, over: Record<string, unknown> = {}, payload: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    mutationId: uuidv7(),
    type: 'kb.put',
    kbId,
    baseRev: 0,
    editSeq: 1,
    payload: { title: '知识库', description: '', icon: null, sortOrder: 1024, pinned: false, createdAt: T0, deletedAt: null, ...payload },
    clientAt: T0,
    ...over,
  };
}

function docMutation(kbId: string, docId: string, over: Record<string, unknown> = {}, payload: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    mutationId: uuidv7(),
    type: 'doc.put',
    docId,
    baseRev: 0,
    editSeq: 1,
    payload: {
      kbId,
      parentId: null,
      title: '文档',
      content: '正文',
      icon: null,
      sortOrder: 1024,
      pinned: false,
      createdAt: T0,
      deletedAt: null,
      conflictOf: null,
      attachmentIds: [],
      ...payload,
    },
    clientAt: T0,
    ...over,
  };
}

async function getJson(h: Harness, path: string, token: string): Promise<Record<string, unknown>> {
  const res = await h.request(path, { token });
  expect(res.status).toBe(200);
  return (await res.json()) as Record<string, unknown>;
}

async function postSync(h: Harness, token: string, deviceId: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await h.request('/api/v1/sync', { method: 'POST', token, body: JSON.stringify({ deviceId, ...body }) });
  expect(res.status).toBe(200);
  return (await res.json()) as Record<string, unknown>;
}

describe('Worker pull：能力协商与游标', () => {
  it('缺省 entities=note,setting：不返回 kb/doc，但 nextCursor 越过文档变更', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    const kbId = uuidv7();
    const docId = uuidv7();
    await push(h, a.token, a.deviceId, [kbMutation(kbId)]);
    await push(h, a.token, a.deviceId, [docMutation(kbId, docId)]);
    const noteId = uuidv7();
    await push(h, a.token, a.deviceId, [newNoteMutation({ noteId })]);

    const page = await getJson(h, '/api/v1/sync/pull?after=0&limit=50', a.token);
    const changes = page.changes as Array<Record<string, unknown>>;
    expect(changes.every((c) => c.entityType === 'note' || c.entityType === 'setting')).toBe(true);
    expect(changes.some((c) => c.entityId === noteId)).toBe(true);
    const maxSeq = rawGet<{ s: number }>(h.db, 'SELECT MAX(seq) AS s FROM changes')?.s;
    expect(page.nextCursor).toBe(maxSeq);
    expect(page.hasMore).toBe(false);

    const next = await getJson(h, `/api/v1/sync/pull?after=${String(page.nextCursor)}&limit=50`, a.token);
    expect(next.changes).toEqual([]);
    expect(next.nextCursor).toBe(maxSeq);
  });

  it('POST /sync 声明 entities=note,setting,kb,doc：返回 kb/doc 当前快照', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    const kbId = uuidv7();
    const docId = uuidv7();
    await push(h, a.token, a.deviceId, [kbMutation(kbId), docMutation(kbId, docId)]);

    const body = await postSync(h, a.token, a.deviceId, { after: 0, limit: 50, entities: ['note', 'setting', 'kb', 'doc'] });
    const changes = body.changes as Array<Record<string, unknown>>;
    const kbChange = changes.find((c) => c.entityType === 'kb' && c.entityId === kbId);
    expect(kbChange).toMatchObject({ op: 'upsert', rev: 1 });
    expect(kbChange?.kb).toMatchObject({ id: kbId, title: '知识库', rev: 1, deletedAt: null });
    const docChange = changes.find((c) => c.entityType === 'doc' && c.entityId === docId);
    expect(docChange?.doc).toMatchObject({ id: docId, kbId, title: '文档', content: '正文', rev: 1, attachmentIds: [] });

    // 未声明 entities 的旧客户端形状：同一批数据只看到 note/setting
    const old = await postSync(h, a.token, a.deviceId, { after: 0, limit: 50 });
    expect((old.changes as Array<Record<string, unknown>>).some((c) => c.entityType === 'kb' || c.entityType === 'doc')).toBe(false);
  });

  it('纯文档变更页：过滤后 changes 为空但 nextCursor 前进且 hasMore 按原始行计算', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    const kbId = uuidv7();
    await push(h, a.token, a.deviceId, [kbMutation(kbId)]);
    await push(h, a.token, a.deviceId, [docMutation(kbId, uuidv7()), docMutation(kbId, uuidv7()), docMutation(kbId, uuidv7())]);

    let after = 0;
    let seen = 0;
    for (let i = 0; i < 10; i++) {
      const page = await getJson(h, `/api/v1/sync/pull?after=${after}&limit=1`, a.token);
      const changes = page.changes as Array<Record<string, unknown>>;
      expect(changes.length).toBe(0);
      const next = Number(page.nextCursor);
      expect(next).toBeGreaterThan(after);
      after = next;
      seen++;
      if (!page.hasMore) break;
    }
    expect(seen).toBeGreaterThan(1);
    const maxSeq = rawGet<{ s: number }>(h.db, 'SELECT MAX(seq) AS s FROM changes')?.s;
    expect(after).toBe(maxSeq);
  });

  it('单页 512KB 字节预算：大文档截断并给出下一页游标，保证前进', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    const kbId = uuidv7();
    await push(h, a.token, a.deviceId, [kbMutation(kbId)]);
    const big = '中'.repeat(90_000); // UTF-8 约 270KB
    const d1 = uuidv7();
    const d2 = uuidv7();
    await push(h, a.token, a.deviceId, [docMutation(kbId, d1, {}, { content: big, title: '甲' })]);
    await push(h, a.token, a.deviceId, [docMutation(kbId, d2, {}, { content: big, title: '乙' })]);

    const first = await postSync(h, a.token, a.deviceId, { after: 0, limit: 50, entities: ['kb', 'doc'] });
    const docs1 = (first.changes as Array<Record<string, unknown>>).filter((c) => c.entityType === 'doc');
    expect(docs1.length).toBe(1);
    expect(first.hasMore).toBe(true);
    const payloadBytes = new TextEncoder().encode(JSON.stringify(docs1[0])).length;
    expect(payloadBytes).toBeLessThanOrEqual(512 * 1024);
    expect(Number(first.nextCursor)).toBe(Number(docs1[0]!.seq));

    const second = await postSync(h, a.token, a.deviceId, { after: Number(first.nextCursor), limit: 50, entities: ['kb', 'doc'] });
    const docs2 = (second.changes as Array<Record<string, unknown>>).filter((c) => c.entityType === 'doc');
    expect(docs2.length).toBe(1);
    expect((docs2[0]!.doc as Record<string, unknown>).id).toBe(d2);
  });
});

describe('Worker snapshot：文档快照分页与预算', () => {
  it('旧客户端请求形状不变：不返回 knowledgeBases/docs 字段', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    await push(h, a.token, a.deviceId, [newNoteMutation()]);
    const body = await getJson(h, '/api/v1/sync/snapshot?after=&limit=100', a.token);
    expect(Array.isArray(body.notes)).toBe(true);
    expect((body.notes as unknown[]).length).toBe(1);
    expect('knowledgeBases' in body).toBe(false);
    expect('docs' in body).toBe(false);
    expect('kbNextAfter' in body).toBe(false);
  });

  it('entities=kb,doc：按 id keyset 分页返回 knowledgeBases/docs（含墓碑）与下一页游标', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    const kb1 = uuidv7();
    const kb2 = uuidv7();
    const kbOrder = [kb1, kb2].sort();
    await push(h, a.token, a.deviceId, [kbMutation(kb1, {}, { title: '甲库' }), kbMutation(kb2, {}, { title: '乙库' })]);
    const d1 = uuidv7();
    const d2 = uuidv7();
    const d3 = uuidv7();
    await push(h, a.token, a.deviceId, [
      docMutation(kb1, d1, {}, { title: '正常' }),
      docMutation(kb1, d2, {}, { title: '墓碑', deletedAt: T0 - 1000 }),
      docMutation(kb1, d3, {}, { title: '第三篇' }),
    ]);
    const docOrder = [d1, d2, d3].sort();
    const maxSeq = rawGet<{ s: number }>(h.db, 'SELECT MAX(seq) AS s FROM changes')?.s;

    const p1 = await getJson(h, '/api/v1/sync/snapshot?entities=kb,doc&limit=1', a.token);
    expect((p1.knowledgeBases as Array<Record<string, unknown>>).map((k) => k.id)).toEqual([kbOrder[0]]);
    expect(p1.hasMoreKb).toBe(true);
    expect(p1.kbNextAfter).toBe(kbOrder[0]);
    expect((p1.docs as Array<Record<string, unknown>>).map((d) => d.id)).toEqual([docOrder[0]]);
    expect(p1.hasMoreDocs).toBe(true);
    expect(p1.docsNextAfter).toBe(docOrder[0]);
    expect(p1.snapshotCursor).toBe(maxSeq);

    const p2 = await getJson(
      h,
      `/api/v1/sync/snapshot?entities=kb,doc&limit=10&kbAfter=${String(p1.kbNextAfter)}&docsAfter=${String(p1.docsNextAfter)}`,
      a.token,
    );
    expect((p2.knowledgeBases as Array<Record<string, unknown>>).map((k) => k.id)).toEqual([kbOrder[1]]);
    expect(p2.hasMoreKb).toBe(false);
    expect(p2.kbNextAfter).toBeNull();
    const docs2 = p2.docs as Array<Record<string, unknown>>;
    expect(docs2.map((d) => d.id)).toEqual(docOrder.slice(1));
    const allDocs = [...(p1.docs as Array<Record<string, unknown>>), ...docs2];
    expect(allDocs.find((d) => d.id === d2)).toMatchObject({ title: '墓碑', deletedAt: T0 - 1000 });
    expect(p2.hasMoreDocs).toBe(false);
    expect(p2.docsNextAfter).toBeNull();
  });

  it('快照单页 512KB 预算：大文档截断并带 docsNextAfter，续页返回余下', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    const kbId = uuidv7();
    await push(h, a.token, a.deviceId, [kbMutation(kbId)]);
    const big = '文'.repeat(90_000);
    const ids = [uuidv7(), uuidv7()].sort();
    await push(h, a.token, a.deviceId, [
      docMutation(kbId, ids[0]!, {}, { content: big }),
      docMutation(kbId, ids[1]!, {}, { content: big }),
    ]);

    const first = await getJson(h, '/api/v1/sync/snapshot?entities=kb,doc&limit=100', a.token);
    expect((first.docs as Array<Record<string, unknown>>).map((d) => d.id)).toEqual([ids[0]]);
    expect(first.hasMoreDocs).toBe(true);
    expect(first.docsNextAfter).toBe(ids[0]);
    expect(new TextEncoder().encode(JSON.stringify(first.docs)).length).toBeLessThanOrEqual(512 * 1024);

    const second = await getJson(h, `/api/v1/sync/snapshot?entities=kb,doc&limit=100&docsAfter=${String(first.docsNextAfter)}`, a.token);
    expect((second.docs as Array<Record<string, unknown>>).map((d) => d.id)).toEqual([ids[1]]);
    expect(second.hasMoreDocs).toBe(false);
  });
});