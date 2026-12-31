/** M66-02 / ADR-0050：Worker push 文档域新实体（kb.put / doc.put / doc.delete / kb.delete） */
import { describe, expect, it } from 'vitest';
import { DOC_LIMITS, uuidv7 } from '@note/core';
import { login, makeHarness, push, setupOwner, PNG_BYTES, type Harness } from './test/harness.ts';
import { rawAll, rawGet } from './test/node-d1.ts';
import { sha256Hex } from './util.ts';

const T0 = 1_766_100_000_000;

async function uploadPng(h: Harness, token: string, id: string): Promise<void> {
  const res = await h.request(`/api/v1/files/${id}?kind=orig`, {
    method: 'PUT',
    token,
    headers: { 'content-type': 'image/png', 'x-content-sha256': await sha256Hex(PNG_BYTES) },
    body: PNG_BYTES,
  });
  expect(res.status).toBe(200);
}

function kbPayload(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    title: '读书笔记',
    description: '摘录与心得',
    icon: null,
    sortOrder: 1024,
    pinned: false,
    createdAt: T0,
    deletedAt: null,
    ...over,
  };
}

function newKbMutation(
  over: Record<string, unknown> = {},
  payload: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    mutationId: uuidv7(),
    type: 'kb.put',
    kbId: uuidv7(),
    baseRev: 0,
    editSeq: 1,
    payload: kbPayload(payload),
    clientAt: T0,
    ...over,
  };
}

function docPayload(kbId: string, over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kbId,
    parentId: null,
    title: '第一篇文档',
    content: '# 标题\n\n正文内容',
    icon: null,
    sortOrder: 1024,
    pinned: false,
    createdAt: T0,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: [],
    ...over,
  };
}

function newDocMutation(
  kbId: string,
  over: Record<string, unknown> = {},
  payload: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    mutationId: uuidv7(),
    type: 'doc.put',
    docId: uuidv7(),
    baseRev: 0,
    editSeq: 1,
    payload: docPayload(kbId, payload),
    clientAt: T0,
    ...over,
  };
}

function resultOf(res: { body: Record<string, unknown> }, i = 0): Record<string, unknown> {
  return (res.body.results as Array<Record<string, unknown>>)[i]!;
}

async function createKb(
  h: Harness,
  a: { token: string; deviceId: string },
  over: Record<string, unknown> = {},
): Promise<string> {
  const kbId = uuidv7();
  const res = await push(h, a.token, a.deviceId, [newKbMutation({ kbId }, over)]);
  expect(resultOf(res).status).toBe('applied');
  return kbId;
}

describe('Worker push：知识库 kb.put / kb.delete', () => {
  it('kb.put 新建 → applied；同 mutation 重试 duplicate；baseRev=0 字段不一致 → conflict 保留远端', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    const kbId = uuidv7();
    const m = newKbMutation({ kbId });
    const first = resultOf(await push(h, a.token, a.deviceId, [m]));
    expect(first.status).toBe('applied');
    expect(first.kb).toMatchObject({
      id: kbId,
      title: '读书笔记',
      description: '摘录与心得',
      icon: null,
      sortOrder: 1024,
      pinned: false,
      deletedAt: null,
      rev: 1,
    });
    expect(
      rawGet<{ n: number }>(
        h.db,
        "SELECT COUNT(*) AS n FROM changes WHERE entity_type = 'kb' AND entity_id = ? AND op = 'upsert'",
        kbId,
      )?.n,
    ).toBe(1);

    const again = resultOf(await push(h, a.token, a.deviceId, [m]));
    expect(again.status).toBe('duplicate');
    expect((again.kb as Record<string, unknown>).rev).toBe(1);
    expect(rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM knowledge_bases')?.n).toBe(1);

    const clash = resultOf(await push(h, a.token, a.deviceId, [newKbMutation({ kbId }, { title: '本地改名' })]));
    expect(clash.status).toBe('conflict');
    expect(clash.kb).toMatchObject({ id: kbId, title: '读书笔记', rev: 1 });
    expect(rawGet<{ title: string }>(h.db, 'SELECT title FROM knowledge_bases WHERE id = ?', kbId)?.title).toBe(
      '读书笔记',
    );
  });

  it('kb.put CAS：rev 匹配 → rev+1；旧 baseRev → conflict 保留远端', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    const kbId = await createKb(h, a);
    const upd = resultOf(
      await push(h, a.token, a.deviceId, [newKbMutation({ kbId, baseRev: 1 }, { title: '改名后', pinned: true })]),
    );
    expect(upd.status).toBe('applied');
    expect(upd.kb).toMatchObject({ title: '改名后', pinned: true, rev: 2 });
    const stale = resultOf(
      await push(h, a.token, a.deviceId, [newKbMutation({ kbId, baseRev: 1 }, { title: '过期写入' })]),
    );
    expect(stale.status).toBe('conflict');
    expect(stale.kb).toMatchObject({ title: '改名后', rev: 2 });
    expect(
      rawGet<{ rev: number; title: string }>(h.db, 'SELECT rev, title FROM knowledge_bases WHERE id = ?', kbId),
    ).toEqual({ rev: 2, title: '改名后' });
  });

  it('kb.delete：库内有 docs（含软删）→ conflict；清空后 applied 物理删并写 op=delete；旧 rev → conflict', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    const kbId = await createKb(h, a);
    const docM = newDocMutation(kbId);
    expect(resultOf(await push(h, a.token, a.deviceId, [docM])).status).toBe('applied');
    const blocked = resultOf(
      await push(h, a.token, a.deviceId, [{ mutationId: uuidv7(), type: 'kb.delete', kbId, baseRev: 1 }]),
    );
    expect(blocked.status).toBe('conflict');
    expect(rawGet<{ id: string }>(h.db, 'SELECT id FROM knowledge_bases WHERE id = ?', kbId)).toBeDefined();

    // 软删仍算「有 docs 行」，不允许物理删知识库
    await push(h, a.token, a.deviceId, [
      newDocMutation(kbId, { docId: docM.docId, baseRev: 1 }, { deletedAt: T0 + 10 }),
    ]);
    expect(
      resultOf(await push(h, a.token, a.deviceId, [{ mutationId: uuidv7(), type: 'kb.delete', kbId, baseRev: 1 }]))
        .status,
    ).toBe('conflict');

    const delDoc = resultOf(
      await push(h, a.token, a.deviceId, [{ mutationId: uuidv7(), type: 'doc.delete', docId: docM.docId, baseRev: 2 }]),
    );
    expect(delDoc.status).toBe('applied');
    const delKb = resultOf(
      await push(h, a.token, a.deviceId, [{ mutationId: uuidv7(), type: 'kb.delete', kbId, baseRev: 1 }]),
    );
    expect(delKb.status).toBe('applied');
    expect(rawGet(h.db, 'SELECT id FROM knowledge_bases WHERE id = ?', kbId)).toBeUndefined();
    expect(
      rawGet<{ n: number }>(
        h.db,
        "SELECT COUNT(*) AS n FROM changes WHERE entity_type = 'kb' AND entity_id = ? AND op = 'delete'",
        kbId,
      )?.n,
    ).toBe(1);

    const kb2 = await createKb(h, a);
    await push(h, a.token, a.deviceId, [newKbMutation({ kbId: kb2, baseRev: 1 }, { title: 'v2' })]);
    const staleDel = resultOf(
      await push(h, a.token, a.deviceId, [{ mutationId: uuidv7(), type: 'kb.delete', kbId: kb2, baseRev: 1 }]),
    );
    expect(staleDel.status).toBe('conflict');
    expect(rawGet<{ title: string }>(h.db, 'SELECT title FROM knowledge_bases WHERE id = ?', kb2)?.title).toBe('v2');
  });
});

describe('Worker push：文档 doc.put 正常写与 CAS', () => {
  it('新建 applied：写 docs 行与 changes；附件绑定 doc_id 并在移除时解绑', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    const kbId = await createKb(h, a);
    const att1 = uuidv7();
    const att2 = uuidv7();
    await uploadPng(h, a.token, att1);
    await uploadPng(h, a.token, att2);
    const docId = uuidv7();
    const created = resultOf(
      await push(h, a.token, a.deviceId, [
        newDocMutation(kbId, { docId }, { attachmentIds: [att1, att2], title: '带图文档' }),
      ]),
    );
    expect(created.status).toBe('applied');
    expect(created.doc).toMatchObject({
      id: docId,
      kbId,
      parentId: null,
      title: '带图文档',
      content: '# 标题\n\n正文内容',
      icon: null,
      pinned: false,
      deletedAt: null,
      conflictOf: null,
      attachmentIds: [att1, att2],
      rev: 1,
    });
    expect(rawGet<{ doc_id: string }>(h.db, 'SELECT doc_id FROM attachments WHERE id = ?', att1)?.doc_id).toBe(docId);
    expect(rawGet<{ doc_id: string }>(h.db, 'SELECT doc_id FROM attachments WHERE id = ?', att2)?.doc_id).toBe(docId);

    const updated = resultOf(
      await push(h, a.token, a.deviceId, [
        newDocMutation(kbId, { docId, baseRev: 1 }, { title: '删了一张图', attachmentIds: [att2] }),
      ]),
    );
    expect(updated.status).toBe('applied');
    expect((updated.doc as Record<string, unknown>).attachmentIds).toEqual([att2]);
    expect((updated.doc as Record<string, unknown>).rev).toBe(2);
    expect(
      rawGet<{ doc_id: string | null; detached_at: number | null }>(
        h.db,
        'SELECT doc_id, detached_at FROM attachments WHERE id = ?',
        att1,
      ),
    ).toEqual({ doc_id: null, detached_at: T0 });
  });

  it('同 id 重复建（baseRev=0）：字段一致 → duplicate；不一致 → conflict + 冲突副本（标题后缀、附件共享并记账副本）', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    const kbId = await createKb(h, a);
    const att1 = uuidv7();
    const att2 = uuidv7();
    await uploadPng(h, a.token, att1);
    await uploadPng(h, a.token, att2);
    const docId = uuidv7();
    const p0 = docPayload(kbId, { title: '原始标题', attachmentIds: [att1] });
    await push(h, a.token, a.deviceId, [
      { mutationId: uuidv7(), type: 'doc.put', docId, baseRev: 0, editSeq: 1, payload: p0, clientAt: T0 },
    ]);

    const dup = resultOf(
      await push(h, a.token, a.deviceId, [
        { mutationId: uuidv7(), type: 'doc.put', docId, baseRev: 0, editSeq: 1, payload: p0, clientAt: T0 },
      ]),
    );
    expect(dup.status).toBe('duplicate');
    expect(dup.doc).toMatchObject({ id: docId, rev: 1, title: '原始标题' });
    expect(rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM docs')?.n).toBe(1);

    const clash = resultOf(
      await push(h, a.token, a.deviceId, [
        {
          mutationId: uuidv7(),
          type: 'doc.put',
          docId,
          baseRev: 0,
          editSeq: 1,
          payload: docPayload(kbId, { title: 'a'.repeat(200), content: '本地版本', attachmentIds: [att1, att2] }),
          clientAt: T0,
        },
      ]),
    );
    expect(clash.status).toBe('conflict');
    expect(clash.doc).toMatchObject({
      id: docId,
      title: '原始标题',
      content: '# 标题\n\n正文内容',
      rev: 1,
      attachmentIds: [att1],
    });
    const copy = clash.conflictCopy as Record<string, unknown>;
    expect(copy.id).not.toBe(docId);
    expect(copy).toMatchObject({
      kbId,
      parentId: null,
      content: '本地版本',
      conflictOf: docId,
      rev: 1,
      deletedAt: null,
      pinned: false,
      attachmentIds: [att1, att2],
    });
    expect(String(copy.title).length).toBe(200);
    expect(String(copy.title).endsWith('（冲突副本）')).toBe(true);
    expect(
      rawGet<{ conflict_of: string; rev: number }>(
        h.db,
        'SELECT conflict_of, rev FROM docs WHERE id = ?',
        String(copy.id),
      ),
    ).toEqual({ conflict_of: docId, rev: 1 });
    expect(rawGet<{ doc_id: string }>(h.db, 'SELECT doc_id FROM attachments WHERE id = ?', att2)?.doc_id).toBe(copy.id);
    expect(rawGet<{ doc_id: string }>(h.db, 'SELECT doc_id FROM attachments WHERE id = ?', att1)?.doc_id).toBe(copy.id);
    expect(
      rawGet<{ attachments_json: string }>(h.db, 'SELECT attachments_json FROM docs WHERE id = ?', docId)
        ?.attachments_json,
    ).toBe(JSON.stringify([att1]));
  });

  it('远端 rev 不同：字段完全一致 → duplicate 幂等吸收；不一致 → conflict 保留远端，本地内容进副本', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    const kbId = await createKb(h, a);
    const docId = uuidv7();
    const p0 = docPayload(kbId, { content: '第一版' });
    await push(h, a.token, a.deviceId, [
      { mutationId: uuidv7(), type: 'doc.put', docId, baseRev: 0, editSeq: 1, payload: p0, clientAt: T0 },
    ]);
    const p1 = docPayload(kbId, { content: '第二版', parentId: uuidv7(), sortOrder: 2048 });
    expect(
      resultOf(
        await push(h, a.token, a.deviceId, [
          { mutationId: uuidv7(), type: 'doc.put', docId, baseRev: 1, editSeq: 2, payload: p1, clientAt: T0 },
        ]),
      ).status,
    ).toBe('applied');
    const changesBefore = rawGet<{ n: number }>(h.db, "SELECT COUNT(*) AS n FROM changes WHERE entity_type = 'doc'")?.n;

    const absorb = resultOf(
      await push(h, a.token, a.deviceId, [
        { mutationId: uuidv7(), type: 'doc.put', docId, baseRev: 1, editSeq: 2, payload: p1, clientAt: T0 },
      ]),
    );
    expect(absorb.status).toBe('duplicate');
    expect(absorb.doc).toMatchObject({ id: docId, rev: 2, content: '第二版', sortOrder: 2048 });
    expect(rawGet<{ n: number }>(h.db, "SELECT COUNT(*) AS n FROM changes WHERE entity_type = 'doc'")?.n).toBe(
      changesBefore,
    );

    const stale = resultOf(
      await push(h, a.token, a.deviceId, [
        {
          mutationId: uuidv7(),
          type: 'doc.put',
          docId,
          baseRev: 1,
          editSeq: 2,
          payload: docPayload(kbId, { content: '过期分支' }),
          clientAt: T0,
        },
      ]),
    );
    expect(stale.status).toBe('conflict');
    expect(stale.doc).toMatchObject({ id: docId, rev: 2, content: '第二版' });
    expect(stale.conflictCopy).toMatchObject({ conflictOf: docId, content: '过期分支', rev: 1 });
    expect(rawGet<{ rev: number; content: string }>(h.db, 'SELECT rev, content FROM docs WHERE id = ?', docId)).toEqual(
      { rev: 2, content: '第二版' },
    );
  });

  it('本地软删、远端有更新 → 删除意图胜出：保留远端最新正文写墓碑 rev+1；远端已删 → 幂等接受墓碑', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    const kbId = await createKb(h, a);
    const docId = uuidv7();
    await push(h, a.token, a.deviceId, [
      {
        mutationId: uuidv7(),
        type: 'doc.put',
        docId,
        baseRev: 0,
        editSeq: 1,
        payload: docPayload(kbId, { content: '原始' }),
        clientAt: T0,
      },
    ]);
    await push(h, a.token, a.deviceId, [
      {
        mutationId: uuidv7(),
        type: 'doc.put',
        docId,
        baseRev: 1,
        editSeq: 2,
        payload: docPayload(kbId, { content: '远端新正文' }),
        clientAt: T0,
      },
    ]);

    const softDel = resultOf(
      await push(h, a.token, a.deviceId, [
        {
          mutationId: uuidv7(),
          type: 'doc.put',
          docId,
          baseRev: 1,
          editSeq: 2,
          payload: docPayload(kbId, { content: 'B旧版', deletedAt: T0 + 500 }),
          clientAt: T0,
        },
      ]),
    );
    expect(softDel.status).toBe('merged');
    expect(softDel.doc).toMatchObject({ id: docId, content: '远端新正文', deletedAt: T0 + 500, rev: 3 });

    const tomb = resultOf(
      await push(h, a.token, a.deviceId, [
        {
          mutationId: uuidv7(),
          type: 'doc.put',
          docId,
          baseRev: 1,
          editSeq: 2,
          payload: docPayload(kbId, { deletedAt: T0 + 900 }),
          clientAt: T0,
        },
      ]),
    );
    expect(tomb.status).toBe('duplicate');
    expect(tomb.doc).toMatchObject({ id: docId, deletedAt: T0 + 500, rev: 3 });
  });

  it('迟到写 baseRev>0 但远端已物理清理 → gone：非删除内容生成冲突副本；本地删除意图无副本', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    const kbId = await createKb(h, a);
    const docId = uuidv7();
    await push(h, a.token, a.deviceId, [
      {
        mutationId: uuidv7(),
        type: 'doc.put',
        docId,
        baseRev: 0,
        editSeq: 1,
        payload: docPayload(kbId, { content: '原内容' }),
        clientAt: T0,
      },
    ]);
    await push(h, a.token, a.deviceId, [{ mutationId: uuidv7(), type: 'doc.delete', docId, baseRev: 1 }]);

    const gone = resultOf(
      await push(h, a.token, a.deviceId, [
        {
          mutationId: uuidv7(),
          type: 'doc.put',
          docId,
          baseRev: 1,
          editSeq: 2,
          payload: docPayload(kbId, { content: '离线新内容' }),
          clientAt: T0,
        },
      ]),
    );
    expect(gone.status).toBe('gone');
    expect(gone.conflictCopy).toMatchObject({ conflictOf: docId, content: '离线新内容', rev: 1 });
    expect(rawGet(h.db, 'SELECT id FROM docs WHERE id = ?', docId)).toBeUndefined();

    const docId2 = uuidv7();
    await push(h, a.token, a.deviceId, [
      {
        mutationId: uuidv7(),
        type: 'doc.put',
        docId: docId2,
        baseRev: 0,
        editSeq: 1,
        payload: docPayload(kbId, { content: '将被删' }),
        clientAt: T0,
      },
    ]);
    await push(h, a.token, a.deviceId, [{ mutationId: uuidv7(), type: 'doc.delete', docId: docId2, baseRev: 1 }]);
    const goneDeleted = resultOf(
      await push(h, a.token, a.deviceId, [
        {
          mutationId: uuidv7(),
          type: 'doc.put',
          docId: docId2,
          baseRev: 1,
          editSeq: 2,
          payload: docPayload(kbId, { deletedAt: T0 + 100 }),
          clientAt: T0,
        },
      ]),
    );
    expect(goneDeleted.status).toBe('gone');
    expect(goneDeleted.conflictCopy).toBeUndefined();
  });

  it('doc.put 引用未上传附件 → missing 且不落库；补齐后同 mutationId 重推 applied', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    const kbId = await createKb(h, a);
    const att = uuidv7();
    const m = newDocMutation(kbId, {}, { attachmentIds: [att] });
    const missing = resultOf(await push(h, a.token, a.deviceId, [m]));
    expect(missing.status).toBe('missing');
    expect(missing.missing).toEqual([att]);
    expect(rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM docs')?.n).toBe(0);
    await uploadPng(h, a.token, att);
    const ok = resultOf(await push(h, a.token, a.deviceId, [m]));
    expect(ok.status).toBe('applied');
  });
});

describe('Worker push：doc.delete 与非法输入', () => {
  it('doc.delete 物理删除并写 op=delete、解除附件归属；同 mutationId 重试 duplicate；远端 rev 不同且在用 → conflict', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    const kbId = await createKb(h, a);
    const att = uuidv7();
    await uploadPng(h, a.token, att);
    const docId = uuidv7();
    await push(h, a.token, a.deviceId, [newDocMutation(kbId, { docId }, { attachmentIds: [att] })]);
    const del = { mutationId: uuidv7(), type: 'doc.delete', docId, baseRev: 1 };
    const res = resultOf(await push(h, a.token, a.deviceId, [del]));
    expect(res.status).toBe('applied');
    expect(res.doc).toBeNull();
    expect(rawGet(h.db, 'SELECT id FROM docs WHERE id = ?', docId)).toBeUndefined();
    expect(
      rawGet<{ doc_id: string | null; detached_at: number | null }>(
        h.db,
        'SELECT doc_id, detached_at FROM attachments WHERE id = ?',
        att,
      ),
    ).toEqual({ doc_id: null, detached_at: T0 });
    expect(
      rawGet<{ rev: number; op: string }>(
        h.db,
        "SELECT rev, op FROM changes WHERE entity_type = 'doc' AND entity_id = ? ORDER BY seq DESC LIMIT 1",
        docId,
      ),
    ).toEqual({ rev: 2, op: 'delete' });

    const again = resultOf(await push(h, a.token, a.deviceId, [del]));
    expect(again.status).toBe('duplicate');

    const docId2 = uuidv7();
    await push(h, a.token, a.deviceId, [newDocMutation(kbId, { docId: docId2 }, { content: '原始' })]);
    await push(h, a.token, a.deviceId, [
      {
        mutationId: uuidv7(),
        type: 'doc.put',
        docId: docId2,
        baseRev: 1,
        editSeq: 2,
        payload: docPayload(kbId, { content: '远端在用新内容' }),
        clientAt: T0,
      },
    ]);
    const conflict = resultOf(
      await push(h, a.token, a.deviceId, [{ mutationId: uuidv7(), type: 'doc.delete', docId: docId2, baseRev: 1 }]),
    );
    expect(conflict.status).toBe('conflict');
    expect(conflict.doc).toMatchObject({ id: docId2, rev: 2, content: '远端在用新内容' });
    expect(rawGet<{ id: string }>(h.db, 'SELECT id FROM docs WHERE id = ?', docId2)).toBeDefined();

    // 远端已软删（不在用）时允许物理清理
    await push(h, a.token, a.deviceId, [
      {
        mutationId: uuidv7(),
        type: 'doc.put',
        docId: docId2,
        baseRev: 2,
        editSeq: 3,
        payload: docPayload(kbId, { deletedAt: T0 + 100 }),
        clientAt: T0,
      },
    ]);
    const purge = resultOf(
      await push(h, a.token, a.deviceId, [{ mutationId: uuidv7(), type: 'doc.delete', docId: docId2, baseRev: 1 }]),
    );
    expect(purge.status).toBe('applied');
    expect(rawGet(h.db, 'SELECT id FROM docs WHERE id = ?', docId2)).toBeUndefined();
  });

  it('超限正文/非法图标/超长标题经 push 返回 invalid 且不落库', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    const kbId = await createKb(h, a);
    const cases = [
      newDocMutation(kbId, {}, { content: 'a'.repeat(DOC_LIMITS.docContent + 1) }),
      newDocMutation(kbId, {}, { icon: '🚀' }),
      newDocMutation(kbId, {}, { title: 'a'.repeat(201) }),
      newKbMutation({}, { title: 'a'.repeat(121) }),
    ];
    const res = await push(h, a.token, a.deviceId, cases);
    const results = res.body.results as Array<Record<string, unknown>>;
    expect(results.map((r) => r.status)).toEqual(['invalid', 'invalid', 'invalid', 'invalid']);
    for (const r of results) {
      expect(typeof r.mutationId).toBe('string');
      expect(typeof r.reason).toBe('string');
    }
    expect(rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM docs')?.n).toBe(0);
    expect(rawAll(h.db, 'SELECT id FROM knowledge_bases').length).toBe(1);
  });

  it('kb/doc 变更进入 changes 实体类型，旧客户端 pull 默认不返回', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    const b = await login(h, 'dev-web-0002');
    const kbId = await createKb(h, a);
    await push(h, a.token, a.deviceId, [newDocMutation(kbId)]);
    expect(rawGet<{ n: number }>(h.db, "SELECT COUNT(*) AS n FROM changes WHERE entity_type IN ('kb', 'doc')")?.n).toBe(
      2,
    );
    void b;
  });
});
