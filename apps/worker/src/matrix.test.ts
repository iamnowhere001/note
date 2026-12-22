import { describe, expect, it } from 'vitest';
import { sha256Hex } from './util.ts';
import { login, makeHarness, newNoteMutation, PNG_BYTES, push, setupOwner, type Harness } from './test/harness.ts';
import { rawAll, rawGet } from './test/node-d1.ts';

const PNG_SHA = (): Promise<string> => sha256Hex(PNG_BYTES);

async function uploadPng(h: Harness, token: string, id: string): Promise<void> {
  const res = await h.request(`/api/v1/files/${id}?kind=orig`, {
    method: 'PUT',
    token,
    headers: { 'content-type': 'image/png', 'x-content-sha256': await PNG_SHA() },
    body: PNG_BYTES,
  });
  expect(res.status).toBe(200);
}

function putNote(
  token: string,
  deviceId: string,
  noteId: string,
  baseRev: number,
  payload: Record<string, unknown>,
  mutationId = crypto.randomUUID(),
) {
  return { token, deviceId, mutation: { mutationId, type: 'note.put', noteId, baseRev, editSeq: 2, payload } };
}

function basePayload(content: string, attachmentIds: string[] = []) {
  return { content, createdAt: 1_766_000_000_000, pinned: false, deletedAt: null, conflictOf: null, attachmentIds };
}

describe('§6.7 同步边界矩阵补全', () => {
  it('同一 mutation 重试 3 次只产生 1 个版本与 0 个冲突副本', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    const m = newNoteMutation({}, { content: '重试卡片' });
    const r1 = (await push(h, a.token, a.deviceId, [m])).body.results as Array<Record<string, unknown>>;
    const r2 = (await push(h, a.token, a.deviceId, [m])).body.results as Array<Record<string, unknown>>;
    const r3 = (await push(h, a.token, a.deviceId, [m])).body.results as Array<Record<string, unknown>>;
    expect(r1[0]!.status).toBe('applied');
    expect(r2[0]!.status).toBe('duplicate');
    expect(r3[0]!.status).toBe('duplicate');
    const revs = rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM note_revisions WHERE note_id = ?', m.noteId as string);
    expect(revs?.n).toBe(1);
    const copies = rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM notes WHERE conflict_of IS NOT NULL');
    expect(copies?.n).toBe(0);
  });

  it('整批原子：push 写批次中途失败（模拟 1102 中断）→ 整批回滚无半套数据；同批 ID 重试全部成功', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    const m1 = newNoteMutation({}, { content: '同批第一条' });
    const m2 = newNoteMutation({}, { content: '同批第二条' });
    const db = h.db;
    const origBatch = db.batch.bind(db);
    let calls = 0;
    db.batch = async (stmts) => {
      calls += 1;
      if (calls === 1) throw new Error('1102 worker killed');
      return origBatch(stmts);
    };
    const partial = await push(h, a.token, a.deviceId, [m1, m2]);
    const partialResults = partial.body.results as Array<Record<string, unknown>>;
    expect(partialResults.map((r) => r.status)).toEqual(['retry', 'retry']);
    db.batch = origBatch;
    expect(rawGet(h.db, 'SELECT id FROM notes WHERE id = ?', m1.noteId as string)).toBeUndefined();
    expect(rawGet(h.db, 'SELECT id FROM notes WHERE id = ?', m2.noteId as string)).toBeUndefined();
    expect(rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM changes')?.n).toBe(0);

    const retry = await push(h, a.token, a.deviceId, [m1, m2]);
    const results = retry.body.results as Array<Record<string, unknown>>;
    expect(results.map((r) => r.status)).toEqual(['applied', 'applied']);
    for (const id of [m1.noteId as string, m2.noteId as string]) {
      const n = rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM note_revisions WHERE note_id = ?', id)?.n;
      expect(n).toBe(1);
    }
    expect(rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM notes WHERE conflict_of IS NOT NULL')?.n).toBe(0);
  });

  it('批量内混合多条：1 条冲突 + 1 条正常沿用同一事务原子提交，结果顺序与入参一致', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    const b = await login(h, 'dev-web-0002');
    const conflictId = crypto.randomUUID();
    await push(h, a.token, a.deviceId, [newNoteMutation({ noteId: conflictId }, { content: '原始' })]);
    await push(h, a.token, a.deviceId, [putNote(a.token, a.deviceId, conflictId, 1, basePayload('远端更新')).mutation]);
    const fresh = newNoteMutation({}, { content: '新卡片' });
    const stale = putNote(b.token, b.deviceId, conflictId, 1, basePayload('本地冲突')).mutation;
    const res = (await push(h, b.token, b.deviceId, [fresh, stale])).body.results as Array<Record<string, unknown>>;
    expect(res).toHaveLength(2);
    expect(res[0]).toMatchObject({ mutationId: fresh.mutationId, status: 'applied' });
    expect(res[1]).toMatchObject({ mutationId: stale.mutationId, status: 'conflict' });
    expect(rawGet(h.db, 'SELECT id FROM notes WHERE id = ?', fresh.noteId as string)).toBeDefined();
    expect(rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM notes WHERE conflict_of = ?', conflictId)?.n).toBe(1);
  });

  it('两个请求并发基于同一 baseRev：一个成功、另一个 CAS 失败重读裁决，无半套数据', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    const b = await login(h, 'dev-web-0002');
    const id = crypto.randomUUID();
    await push(h, a.token, a.deviceId, [newNoteMutation({ noteId: id }, { content: '原始' })]);
    const pa = putNote(a.token, a.deviceId, id, 1, basePayload('版本 A'));
    const pb = putNote(b.token, b.deviceId, id, 1, basePayload('版本 B'));
    const [ra, rb] = await Promise.all([
      push(h, pa.token, pa.deviceId, [pa.mutation]),
      push(h, pb.token, pb.deviceId, [pb.mutation]),
    ]);
    const sa = (ra.body.results as Array<Record<string, unknown>>)[0]!.status;
    const sb = (rb.body.results as Array<Record<string, unknown>>)[0]!.status;
    expect(['applied', 'conflict']).toContain(sa);
    expect(['applied', 'conflict']).toContain(sb);
    expect([sa, sb].sort()).toEqual(['applied', 'conflict']);

    const note = rawGet<{ rev: number }>(h.db, 'SELECT rev FROM notes WHERE id = ?', id)!;
    const revs = rawAll<{ rev: number }>(h.db, 'SELECT rev FROM note_revisions WHERE note_id = ? ORDER BY rev ASC', id).map((r) => r.rev);
    expect(revs).toEqual([1, 2, 3]);
    expect(note.rev).toBe(3);
    const changes = rawAll<{ rev: number }>(h.db, 'SELECT rev FROM changes WHERE entity_id = ? ORDER BY seq ASC', id);
    expect(changes.map((c) => c.rev)).toEqual([1, 2, 3]);
    const copy = rawGet<{ conflict_of: string; rev: number }>(h.db, 'SELECT conflict_of, rev FROM notes WHERE conflict_of = ?', id);
    expect(copy).toMatchObject({ conflict_of: id, rev: 1 });
    // 冲突副本自身也有完整的 revision 与 change
    expect(rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM changes WHERE entity_type = ? AND entity_id = ?', 'note', copy ? (rawGet<{ id: string }>(h.db, 'SELECT id FROM notes WHERE conflict_of = ?', id)?.id ?? '') : '')?.n).toBe(1);
  });

  it('双方各加一张图：正文可合并时附件并集；不可合并时原卡带远端附件、副本带本地附件，字节都在 R2', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    const b = await login(h, 'dev-web-0002');
    const [a1, a2, a3] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
    for (const id of [a1, a2, a3]) await uploadPng(h, a.token, id);

    const mergeId = crypto.randomUUID();
    await push(h, a.token, a.deviceId, [newNoteMutation({ noteId: mergeId }, basePayload('第一行\n第二行\n', [a1!]))]);
    const ma = putNote(a.token, a.deviceId, mergeId, 1, basePayload('第一行（A）\n第二行\n', [a1!, a2!]));
    const mb = putNote(b.token, b.deviceId, mergeId, 1, basePayload('第一行\n第二行（B）\n', [a1!, a3!]));
    expect(((await push(h, ma.token, ma.deviceId, [ma.mutation])).body.results as Array<Record<string, unknown>>)[0]!.status).toBe('applied');
    const mergedRes = ((await push(h, mb.token, mb.deviceId, [mb.mutation])).body.results as Array<Record<string, unknown>>)[0]!;
    expect(mergedRes.status).toBe('merged');
    expect((mergedRes.note as Record<string, unknown>).attachmentIds).toEqual([a1, a2, a3]);

    const conflictId = crypto.randomUUID();
    await push(h, a.token, a.deviceId, [newNoteMutation({ noteId: conflictId }, basePayload('原始', [a1!]))]);
    const ca = putNote(a.token, a.deviceId, conflictId, 1, basePayload('A 改写', [a1!, a2!]));
    const cb = putNote(b.token, b.deviceId, conflictId, 1, basePayload('B 改写', [a1!, a3!]));
    await push(h, ca.token, ca.deviceId, [ca.mutation]);
    const conflictRes = ((await push(h, cb.token, cb.deviceId, [cb.mutation])).body.results as Array<Record<string, unknown>>)[0]!;
    expect(conflictRes.status).toBe('conflict');
    expect((conflictRes.note as Record<string, unknown>).attachmentIds).toEqual([a1, a2]);
    expect((conflictRes.conflictCopy as Record<string, unknown>).attachmentIds).toEqual([a1, a3]);
    for (const id of [a1, a2, a3]) expect(h.r2.map.has(`a/${id}/orig`)).toBe(true);
    expect(rawGet<{ note_id: string }>(h.db, 'SELECT note_id FROM attachments WHERE id = ?', a3!)?.note_id).toBe((conflictRes.conflictCopy as Record<string, unknown>).id);
  });

  it('一方删图、另一方改正文：该图引用保留（并集优先）', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    const b = await login(h, 'dev-web-0002');
    const [img1, img2] = [crypto.randomUUID(), crypto.randomUUID()];
    await uploadPng(h, a.token, img1!);
    await uploadPng(h, a.token, img2!);
    const id = crypto.randomUUID();
    await push(h, a.token, a.deviceId, [newNoteMutation({ noteId: id }, basePayload('第一行\n第二行\n', [img1!, img2!]))]);
    const edit = putNote(a.token, a.deviceId, id, 1, basePayload('第一行（改正文）\n第二行\n', [img1!, img2!]));
    const delImg = putNote(b.token, b.deviceId, id, 1, basePayload('第一行\n第二行\n', [img2!]));
    await push(h, edit.token, edit.deviceId, [edit.mutation]);
    const res = ((await push(h, delImg.token, delImg.deviceId, [delImg.mutation])).body.results as Array<Record<string, unknown>>)[0]!;
    expect(res.status).toBe('merged');
    expect((res.note as Record<string, unknown>).attachmentIds).toEqual([img1, img2]);
  });

  it('旧协议版本访问写接口 → 426，不写入任何数据', async () => {
    const h = await makeHarness();
    const a = await setupOwner(h);
    const before = rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM changes')?.n ?? 0;
    const res = await h.app.fetch(
      new Request('https://note.test/api/v1/sync/push', {
        method: 'POST',
        headers: {
          origin: 'https://note.test',
          'x-note-protocol': '0',
          authorization: `Bearer ${a.token}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ deviceId: a.deviceId, mutations: [newNoteMutation()] }),
      }),
      h.env,
    );
    expect(res.status).toBe(426);
    expect((await res.json()) as Record<string, unknown>).toMatchObject({ error: 'protocol_unsupported', minProtocol: 3 });
    expect(rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM changes')?.n).toBe(before);
  });
});
