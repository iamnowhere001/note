/** POST /api/v1/sync（ADR-0035）：单请求 = 可选的一批 push + 一页 pull */
import { describe, expect, it } from 'vitest';
import { uuidv7 } from '@note/core';
import { makeHarness, newNoteMutation, PNG_BYTES, setupOwner, type Harness } from './test/harness.ts';
import { sha256Hex } from './util.ts';

async function sync(h: Harness, token: string, body: Record<string, unknown>) {
  const res = await h.request('/api/v1/sync', { method: 'POST', token, body: JSON.stringify(body) });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

describe('POST /api/v1/sync 单往返', () => {
  it('一次请求完成 push + pull：回执按 mutation 对齐，拉取页包含刚提交的卡片', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h, 'dev-sync-0001');
    const m = newNoteMutation({}, { content: '单往返提交' });
    const res = await sync(h, a.token, { deviceId: a.deviceId, after: 0, limit: 50, mutations: [m] });
    expect(res.status).toBe(200);
    const results = res.body.results as Array<Record<string, unknown>>;
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ mutationId: m.mutationId, status: 'applied' });
    const changes = res.body.changes as Array<Record<string, unknown>>;
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ entityType: 'note', entityId: m.noteId, rev: 1 });
    expect(res.body).toMatchObject({ hasMore: false, minCursor: 0, limits: { push: expect.any(Number), pull: expect.any(Number) } });
    expect(res.body.nextCursor).toBeGreaterThanOrEqual(1);
  });

  it('mutations 省略或为空数组时只拉取：results 为空且变更照常返回', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h, 'dev-sync-0002');
    const first = await sync(h, a.token, { deviceId: a.deviceId, after: 0, mutations: [newNoteMutation()] });
    expect(first.status).toBe(200);
    const omitted = await sync(h, a.token, { deviceId: a.deviceId, after: 0 });
    expect(omitted.status).toBe(200);
    expect(omitted.body.results).toEqual([]);
    expect((omitted.body.changes as unknown[]).length).toBe(1);
    const empty = await sync(h, a.token, { deviceId: a.deviceId, after: 0, mutations: [] });
    expect(empty.status).toBe(200);
    expect(empty.body.results).toEqual([]);
    expect((empty.body.changes as unknown[]).length).toBe(1);
  });

  it('非法 mutation 只把该条标为 invalid，不拖累同批合法条目与 pull', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h, 'dev-sync-0003');
    const good = newNoteMutation({}, { content: '合法条目' });
    const bad = { mutationId: uuidv7(), type: 'note.put', noteId: 'not-a-uuid', baseRev: 0, payload: {} };
    const res = await sync(h, a.token, { deviceId: a.deviceId, after: 0, mutations: [good, bad] });
    expect(res.status).toBe(200);
    const results = res.body.results as Array<Record<string, unknown>>;
    expect(results[0]).toMatchObject({ mutationId: good.mutationId, status: 'applied' });
    expect(results[1]).toMatchObject({ mutationId: bad.mutationId, status: 'invalid' });
    expect(typeof results[1]!.reason).toBe('string');
    expect((res.body.changes as unknown[]).length).toBe(1);
  });

  it('同批混合实体：note.delete + note.put + setting.put 由统一处理器一次裁决', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h, 'dev-sync-0005');
    const seeded = await sync(h, a.token, { deviceId: a.deviceId, after: 0, mutations: [newNoteMutation()] });
    expect(seeded.status).toBe(200);
    const first = (seeded.body.results as Array<Record<string, unknown>>)[0]!;
    const noteId = (first.note as Record<string, unknown>).id as string;

    const mixed = await sync(h, a.token, {
      deviceId: a.deviceId,
      after: 0,
      mutations: [
        { mutationId: uuidv7(), type: 'note.delete', noteId, baseRev: 1, editSeq: 2 },
        newNoteMutation({}, { content: '同批新建' }),
        { mutationId: uuidv7(), type: 'setting.put', noteId: 'settings', baseRev: 0, editSeq: 1, payload: { value: { theme: 'dark' } } },
      ],
    });
    expect(mixed.status).toBe(200);
    const results = mixed.body.results as Array<Record<string, unknown>>;
    expect(results.map((r) => r.status)).toEqual(['applied', 'applied', 'applied']);
    expect(results[1]).toMatchObject({ note: { content: '同批新建', rev: 1 } });
    expect(results[2]).toMatchObject({ setting: { value: { theme: 'dark' }, rev: 1 } });
    // delete 之后主表已无该卡片；服务端设置已更新
    const deleted = await h.request(`/api/v1/sync/pull?after=0&limit=50`, { token: a.token });
    expect(deleted.status).toBe(200);
    const changes = ((await deleted.json()) as { changes: Array<Record<string, unknown>> }).changes;
    expect(changes.some((c) => c.entityType === 'note' && c.entityId === noteId && c.op === 'delete')).toBe(true);
    expect(changes.some((c) => c.entityType === 'setting')).toBe(true);
  });

  it('附件缺失回执 missing：不写终态回执，PUT 附件后用同一 mutationId 重推为 applied', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h, 'dev-sync-0004');
    const attId = uuidv7();
    const m = newNoteMutation({}, { content: '带图卡片', attachmentIds: [attId] });
    const first = await sync(h, a.token, { deviceId: a.deviceId, after: 0, mutations: [m] });
    expect(first.status).toBe(200);
    const r1 = (first.body.results as Array<Record<string, unknown>>)[0]!;
    expect(r1).toMatchObject({ mutationId: m.mutationId, status: 'missing', missing: [attId] });
    expect(first.body.changes).toEqual([]);

    const sha = await sha256Hex(PNG_BYTES);
    const put = await h.request(`/api/v1/files/${attId}?kind=orig`, {
      method: 'PUT',
      token: a.token,
      headers: { 'content-type': 'image/png', 'x-content-sha256': sha },
      body: PNG_BYTES,
    });
    expect(put.status).toBe(200);

    const retry = await sync(h, a.token, { deviceId: a.deviceId, after: 0, mutations: [m] });
    expect(retry.status).toBe(200);
    const r2 = (retry.body.results as Array<Record<string, unknown>>)[0]!;
    expect(r2).toMatchObject({ mutationId: m.mutationId, status: 'applied', note: { id: m.noteId, attachmentIds: [attId], rev: 1 } });
    expect((retry.body.changes as unknown[]).length).toBe(1);
  });

  it('deviceId 与会话不一致 → 403；after 非法或批次超上限 → 400', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h, 'dev-sync-0004');
    const mismatch = await sync(h, a.token, { deviceId: 'other-device-0000', after: 0, mutations: [newNoteMutation()] });
    expect(mismatch.status).toBe(403);
    expect(mismatch.body.error).toBe('device_mismatch');

    const negative = await sync(h, a.token, { deviceId: a.deviceId, after: -1 });
    expect(negative.status).toBe(400);
    expect(negative.body.error).toBe('bad_request');

    const tooMany = Array.from({ length: 51 }, () => newNoteMutation());
    const over = await sync(h, a.token, { deviceId: a.deviceId, after: 0, mutations: tooMany });
    expect(over.status).toBe(400);
    expect(over.body.error).toBe('bad_request');
  });
});