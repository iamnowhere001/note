/** M66-02 / ADR-0050：维护任务扩展（30 天文档墓碑、到期知识库及文档、孤儿附件 notes+docs 引用并集） */
import { describe, expect, it } from 'vitest';
import { uuidv7 } from '@note/core';
import { makeHarness, PNG_BYTES, push, setupOwner, type Harness } from './test/harness.ts';
import { rawAll, rawGet } from './test/node-d1.ts';
import { sha256Hex } from './util.ts';

const T0 = 1_766_100_000_000;
const DAY = 24 * 60 * 60 * 1000;

async function uploadPng(h: Harness, token: string, id: string): Promise<void> {
  const res = await h.request(`/api/v1/files/${id}?kind=orig`, {
    method: 'PUT',
    token,
    headers: { 'content-type': 'image/png', 'x-content-sha256': await sha256Hex(PNG_BYTES) },
    body: PNG_BYTES,
  });
  expect(res.status).toBe(200);
}

function kbMutation(kbId: string, over: Record<string, unknown> = {}, payload: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    mutationId: uuidv7(),
    type: 'kb.put',
    kbId,
    baseRev: 0,
    editSeq: 1,
    payload: { title: '库', description: '', icon: null, sortOrder: 1024, pinned: false, createdAt: T0, deletedAt: null, ...payload },
    clientAt: T0,
    ...over,
  };
}

function docMutation(docId: string, kbId: string, over: Record<string, unknown> = {}, payload: Record<string, unknown> = {}): Record<string, unknown> {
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

async function runMaintenance(h: Harness, token: string): Promise<Record<string, unknown>> {
  const res = await h.request('/api/v1/maintenance/run', { method: 'POST', token });
  expect(res.status).toBe(200);
  return (await res.json()) as Record<string, unknown>;
}

describe('维护任务：文档域清理', () => {
  it('清理 30 天文档墓碑并解除其附件归属', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    const kbId = uuidv7();
    const docId = uuidv7();
    const att = uuidv7();
    await uploadPng(h, a.token, att);
    await push(h, a.token, a.deviceId, [kbMutation(kbId)]);
    const old = T0 - 40 * DAY;
    await push(h, a.token, a.deviceId, [docMutation(docId, kbId, {}, { deletedAt: old, attachmentIds: [att] })]);
    expect(rawGet<{ doc_id: string }>(h.db, 'SELECT doc_id FROM attachments WHERE id = ?', att)?.doc_id).toBe(docId);

    const res = await runMaintenance(h, a.token);
    expect(rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM docs WHERE id = ?', docId)?.n).toBe(0);
    expect(rawGet<{ doc_id: string | null; detached_at: number | null }>(h.db, 'SELECT doc_id, detached_at FROM attachments WHERE id = ?', att)).toEqual({
      doc_id: null,
      detached_at: T0,
    });
    expect(rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM knowledge_bases WHERE id = ?', kbId)?.n).toBe(1);
    expect((res.step as Record<string, unknown>).docs).toBe(1);
  });

  it('清理到期知识库及其文档并解除附件归属', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    const kbId = uuidv7();
    const docId = uuidv7();
    const att = uuidv7();
    await uploadPng(h, a.token, att);
    await push(h, a.token, a.deviceId, [kbMutation(kbId)]);
    await push(h, a.token, a.deviceId, [docMutation(docId, kbId, {}, { attachmentIds: [att] })]);
    const old = T0 - 40 * DAY;
    await push(h, a.token, a.deviceId, [kbMutation(kbId, { baseRev: 1, editSeq: 2 }, { deletedAt: old })]);

    const res = await runMaintenance(h, a.token);
    expect(rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM knowledge_bases WHERE id = ?', kbId)?.n).toBe(0);
    expect(rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM docs WHERE id = ?', docId)?.n).toBe(0);
    expect(rawGet<{ doc_id: string | null; detached_at: number | null }>(h.db, 'SELECT doc_id, detached_at FROM attachments WHERE id = ?', att)).toEqual({
      doc_id: null,
      detached_at: T0,
    });
    expect((res.step as Record<string, unknown>).kbs).toBe(1);
  });

  it('孤儿附件 GC 检查 notes+docs 引用并集：冲突副本删除后原文档仍引用 → 不删；无人引用 → 删除', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    const kbId = uuidv7();
    const original = uuidv7();
    const copy = uuidv7();
    const shared = uuidv7();
    const orphan = uuidv7();
    await uploadPng(h, a.token, shared);
    await uploadPng(h, a.token, orphan);
    await push(h, a.token, a.deviceId, [kbMutation(kbId)]);
    await push(h, a.token, a.deviceId, [docMutation(original, kbId, {}, { attachmentIds: [shared] })]);
    // 冲突副本共享同一附件 id（doc_id 记账在副本上）
    await push(h, a.token, a.deviceId, [docMutation(copy, kbId, {}, { attachmentIds: [shared], conflictOf: original })]);
    await push(h, a.token, a.deviceId, [{ mutationId: uuidv7(), type: 'doc.delete', docId: copy, baseRev: 1, editSeq: 2, clientAt: T0 }]);

    // 附件已从副本解绑（doc_id NULL）；原文档 attachments_json 仍引用 shared
    expect(rawGet<{ doc_id: string | null }>(h.db, 'SELECT doc_id FROM attachments WHERE id = ?', shared)?.doc_id).toBeNull();
    expect(rawGet<{ doc_id: string | null }>(h.db, 'SELECT doc_id FROM attachments WHERE id = ?', orphan)?.doc_id).toBeNull();

    h.advance(8 * DAY);
    await runMaintenance(h, a.token);

    // shared 仍被原文档引用 → 保留并刷新 detached_at
    expect(rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM attachments WHERE id = ?', shared)?.n).toBe(1);
    // orphan 无任何 notes/docs 引用 → 删除
    expect(rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM attachments WHERE id = ?', orphan)?.n).toBe(0);
    const left = rawAll<{ id: string }>(h.db, 'SELECT id FROM attachments');
    expect(left.map((r) => r.id)).toEqual([shared]);
  });
});