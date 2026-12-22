import { beforeAll, describe, expect, it } from 'vitest';
import { rawGet } from './test/node-d1.ts';
import { OWNER_PASSWORD, login, makeHarness, push, newNoteMutation, setupOwner, type Harness } from './test/harness.ts';

describe('个人 API Token 与开放接口（M7-03 / ADR-0012）', () => {
  let h: Harness;
  let a: { token: string; deviceId: string };
  let pat: string;
  let patId: string;

  beforeAll(async () => {
    h = await makeHarness();
    a = await setupOwner(h);
  });

  /** 模拟 Shortcuts / curl：不带 Origin、只带 X-Note-Protocol 与 Bearer Token */
  function rawPat(path: string, init: RequestInit & { pat: string }): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set('x-note-protocol', '3');
    headers.set('authorization', `Bearer ${init.pat}`);
    if (init.body && typeof init.body === 'string') headers.set('content-type', 'application/json');
    return Promise.resolve(h.app.fetch(new Request(`https://note.test${path}`, { ...init, headers }), h.env));
  }

  it('Token 管理：需会话鉴权；创建只返回一次明文；列表不泄露 Token；撤销后失效；空名称 400；未知 id 404', async () => {
    expect((await h.request('/api/v1/tokens')).status).toBe(401);
    const empty = await h.request('/api/v1/tokens', { method: 'POST', token: a.token, body: JSON.stringify({ name: '  ' }) });
    expect(empty.status).toBe(400);

    const created = await h.request('/api/v1/tokens', { method: 'POST', token: a.token, body: JSON.stringify({ name: 'Raycast' }) });
    expect(created.status).toBe(201);
    const body = (await created.json()) as { token: string; info: { id: string; name: string; lastUsedAt: null } };
    expect(body.token.startsWith('note_pat_')).toBe(true);
    expect(body.token.length).toBeGreaterThan(40);
    expect(body.info).toMatchObject({ name: 'Raycast', lastUsedAt: null, revokedAt: null });
    pat = body.token;
    patId = body.info.id;

    const stored = rawGet<{ token_hash: string }>(h.db, 'SELECT token_hash FROM api_tokens WHERE id = ?', patId);
    expect(stored?.token_hash).not.toBe(pat);
    expect(stored?.token_hash).toMatch(/^[0-9a-f]{64}$/);

    const list = (await (await h.request('/api/v1/tokens', { token: a.token })).json()) as {
      tokens: Array<Record<string, unknown>>;
    };
    expect(list.tokens).toHaveLength(1);
    expect(list.tokens[0]).toMatchObject({ id: patId, name: 'Raycast', revokedAt: null });
    expect(JSON.stringify(list)).not.toContain(pat);

    // PAT 不能用于管理 Token（避免提权）
    expect((await rawPat('/api/v1/tokens', { pat, method: 'GET' })).status).toBe(401);
    expect((await rawPat('/api/v1/tokens', { pat, method: 'POST', body: JSON.stringify({ name: 'x' }) })).status).toBe(401);

    expect((await h.request('/api/v1/tokens/not-exist', { method: 'DELETE', token: a.token })).status).toBe(404);
    const temp = await h.request('/api/v1/tokens', { method: 'POST', token: a.token, body: JSON.stringify({ name: '临时' }) });
    const tempBody = (await temp.json()) as { token: string; info: { id: string } };
    expect((await rawPat('/api/v1/notes/recent', { pat: tempBody.token })).status).toBe(200);
    const revoke = await h.request(`/api/v1/tokens/${tempBody.info.id}`, { method: 'DELETE', token: a.token });
    expect(revoke.status).toBe(200);
    expect((await rawPat('/api/v1/notes/recent', { pat: tempBody.token })).status).toBe(401);
    expect((await rawPat('/api/v1/capture', { pat: tempBody.token, method: 'POST', body: JSON.stringify({ text: '撤销后' }) })).status).toBe(401);
  });

  it('POST /api/v1/capture：PAT 不带 Origin 可创建纯文本卡片，写入 notes/changes/note_revisions，并出现在 pull 里', async () => {
    const before = (await (await h.request('/api/v1/sync/pull?after=0', { token: a.token })).json()) as { nextCursor: number };
    const res = await rawPat('/api/v1/capture', {
      pat,
      method: 'POST',
      body: JSON.stringify({ text: '来自快捷指令的一句话 #灵感' }),
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as { ok: boolean; note: Record<string, unknown> };
    expect(body.ok).toBe(true);
    expect(body.note).toMatchObject({ content: '来自快捷指令的一句话 #灵感', pinned: false, rev: 1, attachmentIds: [] });
    const noteId = body.note.id as string;

    const row = rawGet<{ content: string; last_device_id: string }>(h.db, 'SELECT content, last_device_id FROM notes WHERE id = ?', noteId);
    expect(row?.content).toBe('来自快捷指令的一句话 #灵感');
    expect(row?.last_device_id).toBe(`api:${patId}`);
    expect(rawGet(h.db, 'SELECT 1 FROM note_revisions WHERE note_id = ? AND rev = 1', noteId)).toBeDefined();

    const pull = (await (await h.request(`/api/v1/sync/pull?after=${before.nextCursor}`, { token: a.token })).json()) as {
      changes: Array<{ entityType: string; entityId: string; note?: Record<string, unknown> }>;
    };
    expect(pull.changes.some((c) => c.entityType === 'note' && c.entityId === noteId)).toBe(true);

    // 普通客户端可基于 rev 1 继续编辑（baseRev=1 → applied）
    const edit = await push(h, a.token, a.deviceId, [newNoteMutation({ noteId, baseRev: 1 }, { content: '补充一句', attachmentIds: [] })]);
    expect((edit.body.results as Array<{ status: string }>)[0]!.status).toBe('applied');

    // Token 最近使用时间被记录
    const list = (await (await h.request('/api/v1/tokens', { token: a.token })).json()) as {
      tokens: Array<{ id: string; lastUsedAt: number | null }>;
    };
    expect(list.tokens.find((t) => t.id === patId)?.lastUsedAt).not.toBeNull();
  });

  it('capture 幂等：同一 idempotencyKey 重试返回同一张卡片（duplicate），不新增卡片；空文本 400', async () => {
    const countNotes = () => rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM notes')?.n ?? 0;
    const before = countNotes();
    const key = 'shortcut-2026-12-20-001';
    const first = await rawPat('/api/v1/capture', { pat, method: 'POST', body: JSON.stringify({ text: '幂等卡片', idempotencyKey: key }) });
    expect(first.status).toBe(201);
    const firstBody = (await first.json()) as { note: { id: string } };
    const second = await rawPat('/api/v1/capture', { pat, method: 'POST', body: JSON.stringify({ text: '幂等卡片', idempotencyKey: key }) });
    expect(second.status).toBe(200);
    const secondBody = (await second.json()) as { duplicate: boolean; note: { id: string } };
    expect(secondBody.duplicate).toBe(true);
    expect(secondBody.note.id).toBe(firstBody.note.id);
    expect(countNotes()).toBe(before + 1);

    const bad = await rawPat('/api/v1/capture', { pat, method: 'POST', body: JSON.stringify({ text: '   ' }) });
    expect(bad.status).toBe(400);
    const noAuth = await h.app.fetch(
      new Request('https://note.test/api/v1/capture', {
        method: 'POST',
        headers: { 'x-note-protocol': '3', origin: 'https://note.test', 'content-type': 'application/json' },
        body: JSON.stringify({ text: '匿名' }),
      }),
      h.env,
    );
    expect(noAuth.status).toBe(401);
    // 无 Token 且无 Origin：先被 Origin 校验拦下（403），不泄露接口细节
    const noOrigin = await h.app.fetch(
      new Request('https://note.test/api/v1/capture', {
        method: 'POST',
        headers: { 'x-note-protocol': '3', 'content-type': 'application/json' },
        body: JSON.stringify({ text: '匿名' }),
      }),
      h.env,
    );
    expect(noOrigin.status).toBe(403);
  });

  it('capture 限流：每 Token 每分钟 30 条，第 31 条 429 且带 retry-after；60 秒后恢复', async () => {
    const created = await h.request('/api/v1/tokens', { method: 'POST', token: a.token, body: JSON.stringify({ name: '限流测试' }) });
    const limitedPat = ((await created.json()) as { token: string }).token;
    h.setNow(1_766_100_000_000 + 10 * 60 * 1000);
    for (let i = 0; i < 30; i += 1) {
      const res = await rawPat('/api/v1/capture', { pat: limitedPat, method: 'POST', body: JSON.stringify({ text: `第 ${i} 条` }) });
      expect(res.status).toBe(201);
    }
    const blocked = await rawPat('/api/v1/capture', { pat: limitedPat, method: 'POST', body: JSON.stringify({ text: '超限' }) });
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThanOrEqual(1);
    expect(await blocked.json()).toMatchObject({ error: 'rate_limited' });
    // 只读接口不受发送限流影响
    expect((await rawPat('/api/v1/notes/recent?limit=1', { pat: limitedPat })).status).toBe(200);
    h.advance(61_000);
    const after = await rawPat('/api/v1/capture', { pat: limitedPat, method: 'POST', body: JSON.stringify({ text: '窗口重置' }) });
    expect(after.status).toBe(201);
  });

  it('GET /api/v1/notes/recent：按创建时间倒序返回最近 N 条未删除卡片，limit 夹紧在 1–30', async () => {
    h.setNow(1_766_100_000_000 + 20 * 60 * 1000);
    // 清掉之前的卡片，构造确定的时间顺序
    h.db.db.exec('DELETE FROM changes; DELETE FROM note_revisions; DELETE FROM notes;');
    for (let i = 0; i < 5; i += 1) {
      h.advance(1000);
      const res = await rawPat('/api/v1/capture', { pat, method: 'POST', body: JSON.stringify({ text: `顺序 ${i}`, createdAt: h.env.now!() }) });
      expect(res.status).toBe(201);
    }
    const recent = (await (await rawPat('/api/v1/notes/recent?limit=3', { pat })).json()) as {
      notes: Array<{ content: string }>;
      limit: number;
    };
    expect(recent.limit).toBe(3);
    expect(recent.notes.map((n) => n.content)).toEqual(['顺序 4', '顺序 3', '顺序 2']);

    const defaults = (await (await rawPat('/api/v1/notes/recent', { pat })).json()) as { notes: unknown[]; limit: number };
    expect(defaults.limit).toBe(10);
    expect(defaults.notes).toHaveLength(5);

    const clamped = (await (await rawPat('/api/v1/notes/recent?limit=999', { pat })).json()) as { limit: number };
    expect(clamped.limit).toBe(30);

    // 回收站里的卡片不返回
    const doomedId = rawGet<{ id: string }>(h.db, "SELECT id FROM notes WHERE content = '顺序 4'")!.id;
    h.db.db.prepare('UPDATE notes SET deleted_at = ? WHERE id = ?').run(h.env.now!(), doomedId);
    const afterTrash = (await (await rawPat('/api/v1/notes/recent?limit=2', { pat })).json()) as { notes: Array<{ content: string }> };
    expect(afterTrash.notes.map((n) => n.content)).toEqual(['顺序 3', '顺序 2']);

    // 会话（同源）也能读；缺失协议头 426
    const sessionRead = await h.request('/api/v1/notes/recent?limit=1', { token: a.token });
    expect(sessionRead.status).toBe(200);
    const noProto = await h.app.fetch(
      new Request('https://note.test/api/v1/notes/recent', { headers: { authorization: `Bearer ${pat}` } }),
      h.env,
    );
    expect(noProto.status).toBe(426);
  });

  it('Session 也可调用 capture（走 Origin 校验）；共享令牌上限 10 个，删除账号清空 api_tokens', async () => {
    const beforeList = (await (await h.request('/api/v1/tokens', { token: a.token })).json()) as {
      tokens: Array<{ revokedAt: number | null }>;
    };
    const before = beforeList.tokens.filter((t) => t.revokedAt === null).length;
    const created = await h.request('/api/v1/tokens', { method: 'POST', token: a.token, body: JSON.stringify({ name: '会话捕获' }) });
    expect(created.status).toBe(201);
    // 通过 harness 的 request 会自动带同源 Origin
    const cap = await h.request('/api/v1/capture', { method: 'POST', token: a.token, body: JSON.stringify({ text: '会话捕获的卡片' }) });
    expect(cap.status).toBe(201);
    const raw = await h.app.fetch(
      new Request('https://note.test/api/v1/capture', {
        method: 'POST',
        headers: { 'x-note-protocol': '3', 'content-type': 'application/json', authorization: `Bearer ${a.token}` },
        body: JSON.stringify({ text: '缺 Origin 的会话写请求' }),
      }),
      h.env,
    );
    expect(raw.status).toBe(403);

    // 已有 before + 1 个（限流测试那个 + 会话捕获 = before... 逐个补到上限）
    let current = before + 1;
    while (current < 10) {
      const r = await h.request('/api/v1/tokens', { method: 'POST', token: a.token, body: JSON.stringify({ name: `批量 ${current}` }) });
      expect(r.status).toBe(201);
      current += 1;
    }
    const over = await h.request('/api/v1/tokens', { method: 'POST', token: a.token, body: JSON.stringify({ name: '超出' }) });
    expect(over.status).toBe(409);

    // 删除账号后 Token 一并清空
    const d = await login(h, 'dev-web-tokens');
    const del = await h.request('/api/v1/account', {
      method: 'DELETE',
      token: d.token,
      body: JSON.stringify({ confirm: 'DELETE', password: OWNER_PASSWORD }),
    });
    expect(del.status).toBe(200);
    expect(rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM api_tokens')?.n).toBe(0);
    expect((await rawPat('/api/v1/notes/recent', { pat })).status).toBe(401);
  });
});
describe('服务端迁移文件与 schema 一致（ADR-0012）', () => {
  it('0002_api_tokens.sql 与 SERVER_MIGRATIONS[1] 内容一致', async () => {
    const { readFileSync } = await import('node:fs');
    const { SERVER_MIGRATIONS } = await import('@note/db');
    const file = readFileSync(new URL('../migrations/0002_api_tokens.sql', import.meta.url), 'utf8').trim();
    expect(SERVER_MIGRATIONS.find((m) => m.version === 2)?.sql.trim()).toBe(file);
  });
});
