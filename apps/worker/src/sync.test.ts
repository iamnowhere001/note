import { beforeAll, describe, expect, it } from 'vitest';
import { login, makeHarness, newNoteMutation, push, setupOwner, type Harness } from './test/harness.ts';
import { rawGet } from './test/node-d1.ts';

const DAY = 24 * 60 * 60 * 1000;

/** 按服务端上限翻完所有变更页（LIMITS.pull 下调后单页不再能取全量） */
async function pullAll(h: Harness, token: string): Promise<Array<Record<string, unknown>>> {
  const all: Array<Record<string, unknown>> = [];
  let after = 0;
  for (let guard = 0; guard < 100; guard += 1) {
    const res = await h.request(`/api/v1/sync/pull?after=${after}&limit=100`, { token });
    const page = (await res.json()) as { changes: Array<Record<string, unknown>>; nextCursor: number; hasMore: boolean };
    all.push(...page.changes);
    if (!page.hasMore) break;
    after = page.nextCursor;
  }
  return all;
}

describe('同步协议：push / pull / 冲突 / gone', () => {
  let h: Harness;
  let a: { token: string; deviceId: string };
  let b: { token: string; deviceId: string };

  beforeAll(async () => {
    h = await makeHarness();
    a = await setupOwner(h);
    b = await login(h, 'dev-web-02');
  });

  it('协议头缺失或过旧 → 426；health 免协议头', async () => {
    const health = await h.app.fetch(new Request('https://note.test/api/v1/health'), h.env);
    expect(health.status).toBe(200);
   expect((await health.json()) as Record<string, unknown>).toMatchObject({ name: 'note', protocol: 3, needsSetup: false });

    const noHeader = await h.app.fetch(new Request('https://note.test/api/v1/auth/params'), h.env);
    expect(noHeader.status).toBe(426);
    const old = await h.app.fetch(new Request('https://note.test/api/v1/auth/params', { headers: { 'x-note-protocol': '0' } }), h.env);
    expect(old.status).toBe(426);
  });

  it('新卡片 push → applied；同一 mutationId 重试 → duplicate 且不产生新版本', async () => {
    const m = newNoteMutation();
    const first = await push(h, a.token, a.deviceId, [m]);
    expect(first.status).toBe(200);
    const r1 = (first.body.results as Array<Record<string, unknown>>)[0]!;
    expect(r1.status).toBe('applied');
    const note = r1.note as Record<string, unknown>;
    expect(note).toMatchObject({ id: m.noteId, rev: 1, content: '第一张卡片 #灵感' });

    const again = await push(h, a.token, a.deviceId, [m]);
    const r2 = (again.body.results as Array<Record<string, unknown>>)[0]!;
    expect(r2.status).toBe('duplicate');
    expect((r2.note as Record<string, unknown>).rev).toBe(1);
    const revs = rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM note_revisions WHERE note_id = ?', m.noteId as string);
    expect(revs?.n).toBe(1);
  });

  it('deviceId 与会话设备不一致 → 403', async () => {
    const res = await push(h, a.token, 'someone-else-device', [newNoteMutation()]);
    expect(res.status).toBe(403);
  });

  it('客户端时钟拨到未来 → createdAt 夹紧到接收时间 + 5 分钟，clientCreatedAt 保留原值', async () => {
    const future = 1_766_100_000_000 + 10 * 60 * 60 * 1000;
    const m = newNoteMutation({}, { createdAt: future, content: '来自 2030 年的卡片' });
    const res = await push(h, a.token, a.deviceId, [m]);
    const note = ((res.body.results as Array<Record<string, unknown>>)[0]!).note as Record<string, unknown>;
    expect(note.createdAt).toBe(1_766_100_000_000 + 5 * 60 * 1000);
    expect(note.clientCreatedAt).toBe(future);
  });

  it('双方改不同行 → diff3 自动合并（merged，rev+1）', async () => {
    const id = newNoteMutation({}, { content: '第一行\n第二行\n第三行\n第四行\n' }).noteId as string;
    const base = await push(h, a.token, a.deviceId, [newNoteMutation({ noteId: id }, { content: '第一行\n第二行\n第三行\n第四行\n' })]);
    expect(((base.body.results as Array<Record<string, unknown>>)[0]!).status).toBe('applied');

    // A 改第四行
    const ra = await push(h, a.token, a.deviceId, [
      { mutationId: crypto.randomUUID(), type: 'note.put', noteId: id, baseRev: 1, editSeq: 2, payload: { content: '第一行\n第二行\n第三行\n第四行（Web）\n', createdAt: 1_766_000_000_000, pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [] } },
    ]);
    expect(((ra.body.results as Array<Record<string, unknown>>)[0]!).status).toBe('applied');

    // B 基于 rev1 改第一行
    const rb = await push(h, b.token, b.deviceId, [
      { mutationId: crypto.randomUUID(), type: 'note.put', noteId: id, baseRev: 1, editSeq: 2, payload: { content: '第一行（Mac）\n第二行\n第三行\n第四行\n', createdAt: 1_766_000_000_000, pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [] } },
    ]);
    const res = (rb.body.results as Array<Record<string, unknown>>)[0]!;
    expect(res.status).toBe('merged');
    expect((res.note as Record<string, unknown>)).toMatchObject({ content: '第一行（Mac）\n第二行\n第三行\n第四行（Web）\n', rev: 3 });
  });

  it('双方改同一行 → conflict：原卡片保留远端并产生新 rev，本地内容进正常冲突副本', async () => {
    const id = crypto.randomUUID();
    await push(h, a.token, a.deviceId, [newNoteMutation({ noteId: id }, { content: '原始内容' })]);
    await push(h, a.token, a.deviceId, [
      { mutationId: crypto.randomUUID(), type: 'note.put', noteId: id, baseRev: 1, editSeq: 2, payload: { content: '远端版本', createdAt: 1_766_000_000_000, pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [] } },
    ]);
    const staleMutationId = crypto.randomUUID();
    const rb = await push(h, b.token, b.deviceId, [
      { mutationId: staleMutationId, type: 'note.put', noteId: id, baseRev: 1, editSeq: 2, payload: { content: '本地版本', createdAt: 1_766_000_000_000, pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [] } },
    ]);
    const res = (rb.body.results as Array<Record<string, unknown>>)[0]!;
    expect(res.status).toBe('conflict');
    expect(res.note).toMatchObject({ id, content: '远端版本', rev: 3 });
    const copy = res.conflictCopy as Record<string, unknown>;
    expect(copy).toMatchObject({ content: '本地版本', rev: 1, conflictOf: id, pinned: false, deletedAt: null });
    expect(copy.id).not.toBe(id);

    // 同一 mutationId 重试 → duplicate，不重复生成冲突副本
    const retry = await push(h, b.token, b.deviceId, [
      { mutationId: staleMutationId, type: 'note.put', noteId: id, baseRev: 1, editSeq: 2, payload: { content: '本地版本', createdAt: 1_766_000_000_000, pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [] } },
    ]);
    expect(((retry.body.results as Array<Record<string, unknown>>)[0]!).status).toBe('duplicate');
    const copies = rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM notes WHERE conflict_of = ?', id);
    expect(copies?.n).toBe(1);
  });

  it('远端已删除 + 本地有修改 → 原卡片保持删除，冲突副本为正常状态', async () => {
    const id = crypto.randomUUID();
    await push(h, a.token, a.deviceId, [newNoteMutation({ noteId: id }, { content: '会被删除' })]);
    await push(h, a.token, a.deviceId, [
      { mutationId: crypto.randomUUID(), type: 'note.put', noteId: id, baseRev: 1, editSeq: 2, payload: { content: '会被删除', createdAt: 1_766_000_000_000, pinned: false, deletedAt: 1_766_050_000_000, conflictOf: null, attachmentIds: [] } },
    ]);
    const rb = await push(h, b.token, b.deviceId, [
      { mutationId: crypto.randomUUID(), type: 'note.put', noteId: id, baseRev: 1, editSeq: 2, payload: { content: '本地修改不应丢', createdAt: 1_766_000_000_000, pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [] } },
    ]);
    const res = (rb.body.results as Array<Record<string, unknown>>)[0]!;
    expect(res.status).toBe('conflict');
    expect(res.note).toMatchObject({ id, deletedAt: 1_766_050_000_000 });
    expect(res.conflictCopy).toMatchObject({ content: '本地修改不应丢', deletedAt: null, conflictOf: id });
  });

  it('本地删除 + 远端更新 → 回收站保留远端最新正文', async () => {
    const id = crypto.randomUUID();
    await push(h, a.token, a.deviceId, [newNoteMutation({ noteId: id }, { content: 'v1' })]);
    await push(h, a.token, a.deviceId, [
      { mutationId: crypto.randomUUID(), type: 'note.put', noteId: id, baseRev: 1, editSeq: 2, payload: { content: 'v2 远端最新', createdAt: 1_766_000_000_000, pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [] } },
    ]);
    const rb = await push(h, b.token, b.deviceId, [
      { mutationId: crypto.randomUUID(), type: 'note.put', noteId: id, baseRev: 1, editSeq: 2, payload: { content: 'v1', createdAt: 1_766_000_000_000, pinned: false, deletedAt: 1_766_060_000_000, conflictOf: null, attachmentIds: [] } },
    ]);
    const res = (rb.body.results as Array<Record<string, unknown>>)[0]!;
    expect(res.status).toBe('merged');
    expect(res.note).toMatchObject({ content: 'v2 远端最新', deletedAt: 1_766_060_000_000, rev: 3 });
  });

  it('请求级非原子：第 2 条 invalid 不影响第 1 条；同批重试第 1 条 duplicate', async () => {
    const m1 = newNoteMutation({}, { content: '同批第一条' });
    const m2 = { mutationId: crypto.randomUUID(), type: 'note.put', noteId: 'not-a-uuid', baseRev: 0, payload: {} };
    const first = await push(h, a.token, a.deviceId, [m1, m2]);
    const r = first.body.results as Array<Record<string, unknown>>;
    expect(r[0]!.status).toBe('applied');
    expect(r[1]!.status).toBe('invalid');
    const again = await push(h, a.token, a.deviceId, [m1, m2]);
    const r2 = again.body.results as Array<Record<string, unknown>>;
    expect(r2[0]!.status).toBe('duplicate');
    expect(r2[1]!.status).toBe('invalid');
  });

  it('批量 push：单请求 20 条在一个事务里一次往返完成；超过 50 条 → 400', async () => {
    const ms = Array.from({ length: 20 }, () => newNoteMutation());
    const res = await push(h, a.token, a.deviceId, ms);
    expect(res.status).toBe(200);
    expect((res.body.results as Array<{ status: string }>).every((r) => r.status === 'applied')).toBe(true);
    const tooMany = Array.from({ length: 51 }, () => newNoteMutation());
    expect((await push(h, a.token, a.deviceId, tooMany)).status).toBe(400);
  });

  it('设置：rev 不一致返回 conflict 与服务端当前值；基于最新 rev 提交成功', async () => {
    const put = (token: string, deviceId: string, baseRev: number, value: Record<string, unknown>) =>
      push(h, token, deviceId, [
        { mutationId: crypto.randomUUID(), type: 'setting.put', noteId: 'settings', baseRev, editSeq: 1, payload: { value } },
      ]);
    const a0 = (await put(a.token, a.deviceId, 0, { reviewCount: 5 })).body.results as Array<Record<string, unknown>>;
    expect(a0[0]).toMatchObject({ status: 'applied', setting: { value: { reviewCount: 5 }, rev: 1 } });
    const b0 = (await put(b.token, b.deviceId, 0, { reviewCount: 7 })).body.results as Array<Record<string, unknown>>;
    expect(b0[0]).toMatchObject({ status: 'conflict', setting: { value: { reviewCount: 5 }, rev: 1 } });
    const b1 = (await put(b.token, b.deviceId, 1, { reviewCount: 3 })).body.results as Array<Record<string, unknown>>;
    expect(b1[0]).toMatchObject({ status: 'applied', setting: { value: { reviewCount: 3 }, rev: 2 } });
  });

  it('pull 分页、游标与 limits；changes 含 note 与 setting 快照', async () => {
    const res = await h.request('/api/v1/sync/pull?after=0&limit=2', { token: a.token });
    expect(res.status).toBe(200);
    const page = (await res.json()) as { changes: Array<Record<string, unknown>>; nextCursor: number; hasMore: boolean; minCursor: number; limits: { push: number; pull: number } };
    expect(page.changes).toHaveLength(2);
    expect(page.hasMore).toBe(true);
    expect(page.minCursor).toBe(0);
    expect(page.limits).toEqual({ push: 2, pull: 30 });
    expect(page.changes[0]).toMatchObject({ seq: 1, entityType: 'note', op: 'upsert', rev: 1 });
    expect(page.changes[0]!.note).toMatchObject({ id: expect.any(String), content: '第一张卡片 #灵感', rev: 1 });

    const rest = await h.request(`/api/v1/sync/pull?after=${page.nextCursor}&limit=100`, { token: a.token });
    const page2 = (await rest.json()) as { changes: Array<Record<string, unknown>>; limits: { push: number; pull: number } };
    expect(page2.changes.length).toBeGreaterThan(0);
    expect(page2.changes.every((c) => (c.seq as number) > page.nextCursor)).toBe(true);
    expect(page2.limits.pull).toBe(30); // 上限被夹紧到 30
  });

  it('清理 30 天后的迟到写 → gone + 冲突副本；change 日志保留墓碑，重放不会复活旧卡片', async () => {
    const id = crypto.randomUUID();
    await push(h, a.token, a.deviceId, [newNoteMutation({ noteId: id }, { content: '将被删除并清理' })]);
    // B 离线时同步到 rev1
    await push(h, a.token, a.deviceId, [
      { mutationId: crypto.randomUUID(), type: 'note.put', noteId: id, baseRev: 1, editSeq: 2, payload: { content: '将被删除并清理', createdAt: 1_766_000_000_000, pinned: false, deletedAt: 1_766_000_100_000, conflictOf: null, attachmentIds: [] } },
    ]);
    const changesBefore = rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM changes WHERE entity_id = ?', id)?.n ?? 0;
    h.advance(31 * DAY);
    const maint = await h.request('/api/v1/maintenance/run', { method: 'POST', token: a.token });
    expect(maint.status).toBe(200);
    expect(((await maint.json()) as { step: { tombstones: number } }).step.tombstones).toBeGreaterThanOrEqual(1);
    expect(rawGet(h.db, 'SELECT id FROM notes WHERE id = ?', id)).toBeUndefined();

    // 离线设备迟到写（baseRev=1）
    const late = await push(h, b.token, b.deviceId, [
      { mutationId: crypto.randomUUID(), type: 'note.put', noteId: id, baseRev: 1, editSeq: 2, payload: { content: '离线设备上的修改', createdAt: 1_766_000_000_000, pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [] } },
    ]);
    const res = (late.body.results as Array<Record<string, unknown>>)[0]!;
    expect(res.status).toBe('gone');
    expect(res.note).toBeNull();
    expect(res.conflictCopy).toMatchObject({ content: '离线设备上的修改', conflictOf: id, deletedAt: null, rev: 1 });
    expect(rawGet(h.db, 'SELECT id FROM notes WHERE id = ?', id)).toBeUndefined();

    // changes 只存索引、不存 payload；最近的变更保留仍有保底条数（2000），所以墓碑行还在
    const changesAfter = rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM changes WHERE entity_id = ?', id)?.n ?? 0;
    expect(changesAfter).toBe(changesBefore);
    const cols = h.db.db.prepare('PRAGMA table_info(changes)').all() as Array<{ name: string }>;
    expect(cols.map((c) => c.name)).toEqual(['seq', 'entity_type', 'entity_id', 'op', 'rev', 'created_at']);
    // 墓碑对应的 notes 行已被物理删除：pull 重放到该条时跳过，不会复活
    const pull = await h.request('/api/v1/sync/pull?after=0&limit=100', { token: b.token });
    const body = (await pull.json()) as { changes: Array<{ entityId: string }> };
    expect(body.changes.some((c) => c.entityId === id)).toBe(false);
  });

  it('彻底删除（note.delete）：物理删除主表与版本、下发 op=delete 变更、重试幂等；远端已恢复时返回 conflict', async () => {
    const id = crypto.randomUUID();
    await push(h, a.token, a.deviceId, [newNoteMutation({ noteId: id }, { content: '将被彻底删除' })]);
    // 先移入回收站 rev2
    await push(h, a.token, a.deviceId, [
      { mutationId: crypto.randomUUID(), type: 'note.put', noteId: id, baseRev: 1, editSeq: 2, payload: { content: '将被彻底删除', createdAt: 1_766_000_000_000, pinned: false, deletedAt: 1_766_000_100_000, conflictOf: null, attachmentIds: [] } },
    ]);
    const delMut = { mutationId: crypto.randomUUID(), type: 'note.delete', noteId: id, baseRev: 2, editSeq: 3 };
    const res = await push(h, a.token, a.deviceId, [delMut]);
    const r = (res.body.results as Array<Record<string, unknown>>)[0]!;
    expect(r.status).toBe('applied');
    expect(r.note).toBeNull();
    expect(rawGet(h.db, 'SELECT id FROM notes WHERE id = ?', id)).toBeUndefined();
    expect(rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM note_revisions WHERE note_id = ?', id)?.n).toBe(0);

    // 同一 mutationId 重试 → duplicate；换新 mutationId 再删 → applied（幂等）
    const retry = await push(h, a.token, a.deviceId, [delMut]);
    expect((retry.body.results as Array<Record<string, unknown>>)[0]).toMatchObject({ status: 'duplicate', note: null });
    const again = await push(h, a.token, a.deviceId, [{ ...delMut, mutationId: crypto.randomUUID() }]);
    expect((again.body.results as Array<Record<string, unknown>>)[0]).toMatchObject({ status: 'applied', note: null });

    // B 拉取到 op=delete 变更且无 note 快照
    const pullChanges = await pullAll(h, b.token);
    const del = pullChanges.find((c) => c.entityId === id && c.op === 'delete');
    expect(del).toMatchObject({ entityType: 'note', entityId: id, op: 'delete', rev: 3 });
    expect(del!.note).toBeUndefined();
    const snapRes = (await (await h.request('/api/v1/sync/snapshot?limit=100', { token: b.token })).json()) as { notes: Array<{ id: string }> };
    expect(snapRes.notes.some((n) => n.id === id)).toBe(false);
  });

  it('彻底删除遇到其他设备已更新（仍在使用）→ conflict 回传远端快照，不删除', async () => {
    const id = crypto.randomUUID();
    await push(h, a.token, a.deviceId, [newNoteMutation({ noteId: id }, { content: 'A 删除前' })]);
    await push(h, b.token, b.deviceId, [
      { mutationId: crypto.randomUUID(), type: 'note.put', noteId: id, baseRev: 1, editSeq: 2, payload: { content: 'B 设备刚编辑过', createdAt: 1_766_000_000_000, pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [] } },
    ]);
    const res = await push(h, a.token, a.deviceId, [{ mutationId: crypto.randomUUID(), type: 'note.delete', noteId: id, baseRev: 1 }]);
    const r = (res.body.results as Array<Record<string, unknown>>)[0]!;
    expect(r.status).toBe('conflict');
    expect(r.note).toMatchObject({ id, content: 'B 设备刚编辑过', rev: 2 });
    expect(rawGet(h.db, 'SELECT id FROM notes WHERE id = ?', id)).toBeTruthy();
  });

  it('pull 同一页同一卡片去重只给最新快照；快照接口按 id 游标翻页并给出 snapshotCursor', async () => {
    const cursorBefore = rawGet<{ seq: number }>(h.db, 'SELECT COALESCE(MAX(seq), 0) AS seq FROM changes')?.seq ?? 0;
    const id = newNoteMutation({}, { content: 'v1 去重测试' }).noteId as string;
    await push(h, a.token, a.deviceId, [newNoteMutation({ noteId: id }, { content: 'v1 去重测试' })]);
    await push(h, a.token, a.deviceId, [
      { mutationId: crypto.randomUUID(), type: 'note.put', noteId: id, baseRev: 1, editSeq: 2, payload: { content: 'v2 去重测试', createdAt: 1_766_000_000_000, pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [] } },
      { mutationId: crypto.randomUUID(), type: 'note.put', noteId: id, baseRev: 2, editSeq: 3, payload: { content: 'v3 去重测试', createdAt: 1_766_000_000_000, pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [] } },
    ]);
    const page = (await (await h.request(`/api/v1/sync/pull?after=${cursorBefore}&limit=100`, { token: a.token })).json()) as {
      changes: Array<{ entityId: string; rev: number; note?: Record<string, unknown> }>;
    };
    const mine = page.changes.filter((c) => c.entityId === id);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ rev: 3, note: { content: 'v3 去重测试', rev: 3 } });

    const snap1 = (await (await h.request('/api/v1/sync/snapshot?limit=1', { token: a.token })).json()) as {
      notes: Array<Record<string, unknown>>;
      nextAfter: string | null;
      hasMore: boolean;
      snapshotCursor: number;
    };
    expect(snap1.notes).toHaveLength(1);
    expect(snap1.hasMore).toBe(true);
    expect(snap1.nextAfter).toBe(snap1.notes[0]!.id);
    expect(snap1.snapshotCursor).toBeGreaterThan(0);
    let after = snap1.nextAfter;
    let seen = 1;
    while (after) {
      const res = (await (await h.request(`/api/v1/sync/snapshot?limit=1&after=${encodeURIComponent(after)}`, { token: a.token })).json()) as typeof snap1;
      seen += res.notes.length;
      after = res.hasMore ? res.nextAfter : null;
    }
    const total = rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM notes')?.n ?? 0;
    expect(seen).toBe(total);
  });

  it('changes 裁剪：保留最近 2000 条（取大）；旧游标 pull 返回 reset:true', async () => {
    const baseNow = h.now;
    const old = baseNow - 40 * DAY;
    const insert = h.db.db.prepare("INSERT INTO changes (entity_type, entity_id, op, rev, created_at) VALUES ('note', ?, 'upsert', 1, ?)");
    for (let i = 0; i < 2105; i += 1) insert.run(`prune-${i}`, old);
    const res = await h.request('/api/v1/maintenance/run', { method: 'POST', token: a.token });
    const body = (await res.json()) as { step: { changes: number } };
    expect(body.step.changes).toBeGreaterThanOrEqual(105);
    // 超出 30 天的旧行只裁掉落在「最近 2000 条」之前的部分（2105 → 2000）
    expect(rawGet<{ n: number }>(h.db, "SELECT COUNT(*) AS n FROM changes WHERE entity_id LIKE 'prune-%'")?.n).toBe(2000);
    const min = (await (await h.request('/api/v1/sync/pull?after=0&limit=5', { token: a.token })).json()) as { minCursor: number; reset?: boolean };
    expect(min.minCursor).toBeGreaterThan(0);
    expect(min.reset).toBe(true);
    const stale = (await (await h.request(`/api/v1/sync/pull?after=${min.minCursor - 1}&limit=5`, { token: a.token })).json()) as { reset?: boolean };
    expect(stale.reset).toBe(true);
    const okCursor = (await (await h.request(`/api/v1/sync/pull?after=${min.minCursor}&limit=5`, { token: a.token })).json()) as { reset?: boolean };
    expect(okCursor.reset).toBeUndefined();
  });

  it('写请求 Origin：缺失或非白名单 → 403 且不写数据；同源与 Tauri 来源放行', async () => {
    const body = JSON.stringify({ deviceId: a.deviceId, mutations: [newNoteMutation()] });
    const changesBefore = rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM changes')?.n ?? 0;
    const missing = await h.app.fetch(
      new Request('https://note.test/api/v1/sync/push', {
        method: 'POST',
        headers: { 'x-note-protocol': '3', authorization: `Bearer ${a.token}`, 'content-type': 'application/json' },
        body,
      }),
      h.env,
    );
    expect(missing.status).toBe(403);
    const evil = await h.app.fetch(
      new Request('https://note.test/api/v1/sync/push', {
        method: 'POST',
        headers: { 'x-note-protocol': '3', origin: 'https://evil.example', authorization: `Bearer ${a.token}`, 'content-type': 'application/json' },
        body,
      }),
      h.env,
    );
    expect(evil.status).toBe(403);
    expect(rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM changes')?.n).toBe(changesBefore);
    const tauri = await h.app.fetch(
      new Request('https://note.test/api/v1/maintenance/run', {
        method: 'POST',
        headers: { 'x-note-protocol': '3', origin: 'tauri://localhost', authorization: `Bearer ${a.token}` },
      }),
      h.env,
    );
    expect(tauri.status).toBe(200);
  });

  it('CORS：Tauri 来源被允许、未知来源不返回 ACAO；OPTIONS 预检 204', async () => {
    const pre = await h.app.fetch(
      new Request('https://note.test/api/v1/sync/pull', { method: 'OPTIONS', headers: { origin: 'tauri://localhost' } }),
      h.env,
    );
    expect(pre.status).toBe(204);
    expect(pre.headers.get('access-control-allow-origin')).toBe('tauri://localhost');
    expect(pre.headers.get('access-control-allow-headers')).toContain('X-Note-Protocol');
    const evil = await h.app.fetch(
      new Request('https://note.test/api/v1/health', { headers: { origin: 'https://evil.example' } }),
      h.env,
    );
    expect(evil.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('CORS：tauri dev 的 Vite 来源（localhost:5173）同样放行，其它本地端口不放行', async () => {
    for (const origin of ['http://localhost:5173', 'http://127.0.0.1:5173']) {
      const pre = await h.app.fetch(
        new Request('https://note.test/api/v1/health', { method: 'OPTIONS', headers: { origin } }),
        h.env,
      );
      expect(pre.status).toBe(204);
      expect(pre.headers.get('access-control-allow-origin')).toBe(origin);
      const res = await h.app.fetch(new Request('https://note.test/api/v1/health', { headers: { origin } }), h.env);
      expect(res.status).toBe(200);
      expect(res.headers.get('access-control-allow-origin')).toBe(origin);
    }
    const other = await h.app.fetch(
      new Request('https://note.test/api/v1/health', { method: 'OPTIONS', headers: { origin: 'http://localhost:9999' } }),
      h.env,
    );
    expect(other.headers.get('access-control-allow-origin')).toBeNull();
  });
});
