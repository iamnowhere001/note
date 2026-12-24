import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { sha256Hex } from './util.ts';
import {
  OWNER_PASSWORD,
  OWNER_PASSWORD_2,
  login,
  makeHarness,
  newNoteMutation,
  PNG_BYTES,
  push,
  setupOwner,
  type Harness,
} from './test/harness.ts';
import { rawGet, rawSql } from './test/node-d1.ts';

const DAY = 24 * 60 * 60 * 1000;
const shaPng = (): Promise<string> => sha256Hex(PNG_BYTES);

describe('鉴权 / 文件 / 备份 / 维护 / 账号', () => {
  let h: Harness;
  let a: { token: string; deviceId: string };

  beforeAll(async () => {
    h = await makeHarness();
  });

  it('初始化：错误 SETUP_TOKEN 403；成功后可登录；重复初始化 409；错误密码 401', async () => {
    const wrong = await h.request('/api/v1/auth/setup', {
      method: 'POST',
      body: JSON.stringify({
        setupToken: 'nope',
        email: 'owner@example.com',
        password: OWNER_PASSWORD,
        device: { id: 'dev-desktop-01', name: 'Mac', platform: 'macos' },
      }),
    });
    expect(wrong.status).toBe(403);

    a = await setupOwner(h);
    expect(a.token.length).toBeGreaterThan(20);

    const again = await h.request('/api/v1/auth/setup', {
      method: 'POST',
      body: JSON.stringify({
        setupToken: 'setup-secret-token',
        email: 'owner@example.com',
        password: OWNER_PASSWORD,
        device: { id: 'dev-desktop-02', name: 'Other', platform: 'macos' },
      }),
    });
    expect(again.status).toBe(409);

    const params = await h.request('/api/v1/auth/params');
    expect(await params.json()).toEqual({ needsSetup: false, email: 'owner@example.com' });

    const badLogin = await h.request('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'owner@example.com', password: 'wrong password 123', device: { id: 'dev-x-0001', name: 'X', platform: 'web' } }),
    });
    expect(badLogin.status).toBe(401);

    const me = await h.request('/api/v1/me', { token: a.token });
    expect(me.status).toBe(200);
    expect(await me.json()).toMatchObject({ email: 'owner@example.com', device: { id: 'dev-desktop-01' }, limits: { push: 20, pull: 50 } });

    const unauth = await h.request('/api/v1/me');
    expect(unauth.status).toBe(401);
  });

  it('Web 渠道使用 HttpOnly Cookie，响应体不返回 token；之后请求凭 Cookie 通过', async () => {
    const res = await h.request('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'owner@example.com',
        password: OWNER_PASSWORD,
        device: { id: 'dev-web-01', name: 'Safari', platform: 'web' },
        channel: 'web',
      }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.token).toBeUndefined();
    const cookie = res.headers.get('set-cookie') ?? '';
    expect(cookie).toContain('note_session=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    const token = /note_session=([^;]+)/.exec(cookie)![1]!;
    const me = await h.request('/api/v1/me', { headers: { cookie: `note_session=${token}` } });
    expect(me.status).toBe(200);
  });

  it('health 返回版本号且与根 package.json 一致；协议过旧的客户端得到 426', async () => {
    const health = await h.app.fetch(new Request('https://note.test/api/v1/health'), h.env);
    expect(health.status).toBe(200);
    const body = (await health.json()) as { protocol: number; minProtocol: number; version?: string };
    const pkg = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')) as { version: string };
    expect(body.version).toBe(pkg.version);
    const old = await h.app.fetch(
      new Request('https://note.test/api/v1/me', { headers: { 'x-note-protocol': '0' } }),
      h.env,
    );
    expect(old.status).toBe(426);
    expect(await old.json()).toMatchObject({ error: 'protocol_unsupported', protocol: body.protocol, minProtocol: body.minProtocol });
  });

  it('桌面渠道返回 Bearer token；Tauri 来源预检放行 Authorization 并可写入', async () => {
    const loginRes = await h.request('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'owner@example.com',
        password: OWNER_PASSWORD,
        device: { id: 'dev-tauri-01', name: 'Mac 桌面端', platform: 'desktop' },
        channel: 'desktop',
      }),
    });
    expect(loginRes.status).toBe(200);
    const body = (await loginRes.json()) as { token?: string };
    expect(body.token?.length).toBeGreaterThan(20);
    const me = await h.request('/api/v1/me', { token: body.token });
    expect(me.status).toBe(200);

    const preflight = await h.app.fetch(
      new Request('https://note.test/api/v1/sync/push', {
        method: 'OPTIONS',
        headers: {
          origin: 'tauri://localhost',
          'access-control-request-method': 'POST',
          'access-control-request-headers': 'authorization,content-type,x-note-protocol',
        },
      }),
      h.env,
    );
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('access-control-allow-origin')).toBe('tauri://localhost');
    expect(preflight.headers.get('access-control-allow-headers')).toContain('Authorization');

    const pushRes = await h.request('/api/v1/sync/push', {
      method: 'POST',
      token: body.token,
      headers: { origin: 'tauri://localhost' },
      body: JSON.stringify({ deviceId: 'dev-tauri-01', mutations: [newNoteMutation()] }),
    });
    expect(pushRes.status).toBe(200);
    expect(pushRes.headers.get('access-control-allow-origin')).toBe('tauri://localhost');
  });

  it('畸形百分号编码的会话 Cookie 按未登录处理（401），而不是让鉴权抛 500', async () => {
    const res = await h.request('/api/v1/me', { headers: { cookie: 'note_session=%E0%A4%A' } });
    expect(res.status).toBe(401);
  });

  it('附件上传：MIME 白名单 / 魔数 / 幂等 / 冲突 / 下载 ETag', async () => {
    const id = crypto.randomUUID();
    const sha = await shaPng();

    const svg = await h.request(`/api/v1/files/${id}?kind=orig`, {
      method: 'PUT',
      token: a.token,
      headers: { 'content-type': 'image/svg+xml', 'x-content-sha256': sha },
      body: PNG_BYTES,
    });
    expect(svg.status).toBe(415);

    const fakePng = await h.request(`/api/v1/files/${id}?kind=orig`, {
      method: 'PUT',
      token: a.token,
      headers: { 'content-type': 'image/png', 'x-content-sha256': sha },
      body: 'not really a png',
    });
    expect(fakePng.status).toBe(400);

    const ok = await h.request(`/api/v1/files/${id}?kind=orig`, {
      method: 'PUT',
      token: a.token,
      headers: { 'content-type': 'image/png', 'x-content-sha256': sha },
      body: PNG_BYTES,
    });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ ok: true, id, kind: 'orig', sha256: sha, bytes: PNG_BYTES.length });

    const idem = await h.request(`/api/v1/files/${id}?kind=orig`, {
      method: 'PUT',
      token: a.token,
      headers: { 'content-type': 'image/png', 'x-content-sha256': sha },
      body: PNG_BYTES,
    });
    expect(idem.status).toBe(204);

    const conflict = await h.request(`/api/v1/files/${id}?kind=orig`, {
      method: 'PUT',
      token: a.token,
      headers: { 'content-type': 'image/png', 'x-content-sha256': 'f'.repeat(64) },
      body: PNG_BYTES,
    });
    expect(conflict.status).toBe(409);

    // 声明哈希与内容不符 → R2 校验失败，不落 D1 行
    const badSha = await h.request(`/api/v1/files/${crypto.randomUUID()}?kind=orig`, {
      method: 'PUT',
      token: a.token,
      headers: { 'content-type': 'image/png', 'x-content-sha256': 'e'.repeat(64) },
      body: PNG_BYTES,
    });
    expect(badSha.status).toBe(500);

    const thumb = await h.request(`/api/v1/files/${id}?kind=thumb`, {
      method: 'PUT',
      token: a.token,
      headers: { 'content-type': 'image/png', 'x-content-sha256': sha },
      body: PNG_BYTES,
    });
    expect(thumb.status).toBe(200);

    const got = await h.request(`/api/v1/files/${id}?kind=orig`, { token: a.token });
    expect(got.status).toBe(200);
    expect(got.headers.get('etag')).toBe(`"${sha}"`);
    expect(new Uint8Array(await got.arrayBuffer())).toEqual(PNG_BYTES);
    const cached = await h.request(`/api/v1/files/${id}?kind=orig`, { token: a.token, headers: { 'if-none-match': `"${sha}"` } });
    expect(cached.status).toBe(304);

    // 卡片引用附件：push 成功且附件归属更新
    const m = newNoteMutation({}, { content: '带图的卡片 #图', attachmentIds: [id] });
    const pushed = await push(h, a.token, a.deviceId, [m]);
    const r = (pushed.body.results as Array<Record<string, unknown>>)[0]!;
    expect(r.status).toBe('applied');
    expect((r.note as Record<string, unknown>).attachmentIds).toEqual([id]);
    expect(rawGet<{ note_id: string }>(h.db, 'SELECT note_id FROM attachments WHERE id = ?', id)?.note_id).toBe(m.noteId);
  });

  it('孤儿附件：未被任何卡片引用且超过 7 天 → 维护接口清理 R2 对象与表行', async () => {
    const id = crypto.randomUUID();
    const sha = await shaPng();
    const up = await h.request(`/api/v1/files/${id}?kind=orig`, {
      method: 'PUT',
      token: a.token,
      headers: { 'content-type': 'image/png', 'x-content-sha256': sha },
      body: PNG_BYTES,
    });
    expect(up.status).toBe(200);
    // 刚上传不会立刻被清理
    const early = await h.request('/api/v1/maintenance/run', { method: 'POST', token: a.token });
    expect(((await early.json()) as { step: { attachments: number } }).step.attachments).toBe(0);
    h.advance(8 * DAY);
    const maint = await h.request('/api/v1/maintenance/run', { method: 'POST', token: a.token });
    const body = (await maint.json()) as { step: { attachments: number } };
    expect(body.step.attachments).toBe(1);
    expect(rawGet(h.db, 'SELECT id FROM attachments WHERE id = ?', id)).toBeUndefined();
    expect(h.r2.map.has(`a/${id}/orig`)).toBe(false);
  });

  it('孤儿附件二次确认：attachments_json 仍引用时只刷新 detached_at，不删对象', async () => {
    const id = crypto.randomUUID();
    const sha = await shaPng();
    const up = await h.request(`/api/v1/files/${id}?kind=orig`, {
      method: 'PUT',
      token: a.token,
      headers: { 'content-type': 'image/png', 'x-content-sha256': sha },
      body: PNG_BYTES,
    });
    expect(up.status).toBe(200);
    const now = h.now;
    const old = now - 8 * DAY;
    rawSql(h.db, 'UPDATE attachments SET note_id = NULL, detached_at = ? WHERE id = ?', old, id);
    rawSql(
      h.db,
      `INSERT INTO notes (id, content, created_at, client_created_at, updated_at, pinned, attachments_json, rev, last_device_id)
       VALUES (?, '引用卡片', ?, ?, ?, 0, ?, 1, 'test')`,
      `note-ref-${id}`,
      old,
      old,
      old,
      JSON.stringify([id]),
    );
    const res = await h.request('/api/v1/maintenance/run', { method: 'POST', token: a.token });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { step: { attachments: number } };
    expect(body.step.attachments).toBe(0);
    const row = rawGet<{ detached_at: number }>(h.db, 'SELECT detached_at FROM attachments WHERE id = ?', id);
    expect(row?.detached_at).toBe(now);
    expect(h.r2.map.has(`a/${id}/orig`)).toBe(true);
  });

  it('会话维护：过期会话与撤销超过 7 天的会话被裁剪，活跃会话保留', async () => {
    const now = h.now;
    rawSql(
      h.db,
      `INSERT INTO sessions (id, device_id, token_hash, expires_at, created_at, last_used_at, refreshed_at, revoked_at)
       VALUES (?, ?, ?, ?, ?, NULL, NULL, NULL)`,
      'sess-expired',
      a.deviceId,
      'hash-expired-1',
      now - 1000,
      now - DAY,
    );
    rawSql(
      h.db,
      `INSERT INTO sessions (id, device_id, token_hash, expires_at, created_at, last_used_at, refreshed_at, revoked_at)
       VALUES (?, ?, ?, ?, ?, NULL, NULL, ?)`,
      'sess-revoked',
      a.deviceId,
      'hash-revoked-1',
      now + DAY,
      now - 9 * DAY,
      now - 8 * DAY,
    );
    const res = await h.request('/api/v1/maintenance/run', { method: 'POST', token: a.token });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { step: { sessions: number } };
    expect(body.step.sessions).toBeGreaterThanOrEqual(2);
    expect(rawGet(h.db, 'SELECT id FROM sessions WHERE id = ?', 'sess-expired')).toBeUndefined();
    expect(rawGet(h.db, 'SELECT id FROM sessions WHERE id = ?', 'sess-revoked')).toBeUndefined();
    expect(rawGet(h.db, 'SELECT id FROM sessions WHERE id != ? AND expires_at > ?', a.deviceId, now)).toBeDefined();
  });

  it('逻辑备份：分片上传 → complete 校验分片 → 列出 → 只保留最近 12 份 → 删除', async () => {
    const putPart = async (date: string, n: number, data: Uint8Array) => {
      const sha = await sha256Hex(data);
      return h.request(`/api/v1/backups/${date}/parts/${n}`, {
        method: 'PUT',
        token: a.token,
        headers: { 'content-type': 'application/gzip', 'x-content-sha256': sha },
        body: data,
      });
    };
    const part = new TextEncoder().encode('fake-gzip-bytes');
    const sha = await sha256Hex(part);
    expect((await putPart('2026-12-19', 1, part)).status).toBe(200);

    const mismatch = await h.request('/api/v1/backups/2026-12-19/complete', {
      method: 'POST',
      token: a.token,
      body: JSON.stringify({ parts: [{ n: 1, sha256: sha, bytes: part.length }, { n: 2, sha256: sha, bytes: part.length }], counts: { notes: 1 } }),
    });
    expect(mismatch.status).toBe(409);

    const complete = await h.request('/api/v1/backups/2026-12-19/complete', {
      method: 'POST',
      token: a.token,
      body: JSON.stringify({ parts: [{ n: 1, sha256: sha, bytes: part.length }], counts: { notes: 3, attachments: 1 } }),
    });
    expect(complete.status).toBe(200);
    expect(h.r2.map.has('backups/2026-12-19/manifest.json')).toBe(true);

    const list1 = (await (await h.request('/api/v1/backups', { token: a.token })).json()) as { backups: Array<Record<string, unknown>> };
    expect(list1.backups).toContainEqual({ date: '2026-12-19', parts: 1, hasManifest: true });

    // 写入 12 个更晚的日期 → 共 13 份，最旧的被裁掉
    for (let i = 1; i <= 12; i += 1) {
      const date = new Date(Date.UTC(2026, 11, 19 + i)).toISOString().slice(0, 10);
      await putPart(date, 1, part);
      const c = await h.request(`/api/v1/backups/${date}/complete`, {
        method: 'POST',
        token: a.token,
        body: JSON.stringify({ parts: [{ n: 1, sha256: sha, bytes: part.length }], counts: { notes: 1 } }),
      });
      expect(c.status).toBe(200);
    }
    const list2 = (await (await h.request('/api/v1/backups', { token: a.token })).json()) as { backups: Array<Record<string, unknown>> };
    expect(list2.backups).toHaveLength(12);
    expect(list2.backups.some((b) => b.date === '2026-12-19')).toBe(false);
    expect([...h.r2.map.keys()].some((k) => k.startsWith('backups/2026-12-19/'))).toBe(false);

    const del = await h.request('/api/v1/backups/2026-12-20', { method: 'DELETE', token: a.token });
    expect(del.status).toBe(200);
    expect([...h.r2.map.keys()].some((k) => k.startsWith('backups/2026-12-20/'))).toBe(false);
  });

  it('设备列表与撤销：被撤销设备的会话立即失效；修改密码撤销其它会话', async () => {
    const c = await login(h, 'dev-web-09');
    const devs = (await (await h.request('/api/v1/devices', { token: a.token })).json()) as { devices: Array<{ id: string }> };
    expect(devs.devices.some((d) => d.id === 'dev-web-09')).toBe(true);
    const revoke = await h.request('/api/v1/devices/dev-web-09', { method: 'DELETE', token: a.token });
    expect(revoke.status).toBe(200);
    expect((await h.request('/api/v1/me', { token: c.token })).status).toBe(401);

    const d = await login(h, 'dev-web-10');
    const changed = await h.request('/api/v1/account/password', {
      method: 'POST',
      token: a.token,
      body: JSON.stringify({ newPassword: OWNER_PASSWORD_2 }),
    });
    expect(changed.status).toBe(200);
    expect((await h.request('/api/v1/me', { token: a.token })).status).toBe(200);
    expect((await h.request('/api/v1/me', { token: d.token })).status).toBe(401);
    const oldLogin = await h.request('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'owner@example.com', password: OWNER_PASSWORD, device: { id: 'dev-web-11', name: 'X', platform: 'web' } }),
    });
    expect(oldLogin.status).toBe(401);
    const d2 = await login(h, 'dev-web-12', OWNER_PASSWORD_2);
    expect((await h.request('/api/v1/me', { token: d2.token })).status).toBe(200);
  });

  it('删除账号：二次确认与密码校验；成功后清空 D1 与 R2，回到未初始化状态', async () => {
    // 先放一个备份对象
    await h.request('/api/v1/backups/2027-01-01/parts/1', {
      method: 'PUT',
      token: a.token,
      headers: { 'content-type': 'application/gzip', 'x-content-sha256': await sha256Hex('x') },
      body: 'x',
    });
    const bad = await h.request('/api/v1/account', { method: 'DELETE', token: a.token, body: JSON.stringify({ confirm: 'DELETE', password: 'wrong wrong wrong' }) });
    expect(bad.status).toBe(403);
    const noConfirm = await h.request('/api/v1/account', { method: 'DELETE', token: a.token, body: JSON.stringify({ confirm: 'yes', password: OWNER_PASSWORD_2 }) });
    expect(noConfirm.status).toBe(400);
    // 先写入知识库与文档，注销后两表也必须清空
    const kbId = crypto.randomUUID();
    const docId = crypto.randomUUID();
    const syncRes = await h.request('/api/v1/sync/push', {
      method: 'POST',
      token: a.token,
      body: JSON.stringify({
        deviceId: a.deviceId,
        mutations: [
          {
            mutationId: crypto.randomUUID(),
            type: 'kb.put',
            kbId,
            baseRev: 0,
            editSeq: 1,
            payload: { title: '待注销', description: '', icon: null, sortOrder: 1024, pinned: false, createdAt: h.now, deletedAt: null },
          },
          {
            mutationId: crypto.randomUUID(),
            type: 'doc.put',
            docId,
            baseRev: 0,
            editSeq: 1,
            payload: {
              kbId,
              parentId: null,
              title: '文档',
              content: '注销前正文',
              icon: null,
              sortOrder: 1024,
              pinned: false,
              createdAt: h.now,
              deletedAt: null,
              conflictOf: null,
              attachmentIds: [],
            },
          },
        ],
      }),
    });
    expect(syncRes.status).toBe(200);
    expect(rawGet(h.db, 'SELECT id FROM knowledge_bases WHERE id = ?', kbId)).toBeDefined();
    expect(rawGet(h.db, 'SELECT id FROM docs WHERE id = ?', docId)).toBeDefined();
    const ok = await h.request('/api/v1/account', { method: 'DELETE', token: a.token, body: JSON.stringify({ confirm: 'DELETE', password: OWNER_PASSWORD_2 }) });
    expect(ok.status).toBe(200);
    expect(h.r2.map.size).toBe(0);
    expect(rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM knowledge_bases')?.n).toBe(0);
    expect(rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM docs')?.n).toBe(0);
    const health = (await (await h.request('/api/v1/health')).json()) as Record<string, unknown>;
    expect(health.needsSetup).toBe(true);
    expect((await h.request('/api/v1/me', { token: a.token })).status).toBe(401);
  });
});

describe('连接令牌下线（ADR-0048）', () => {
  it('连接令牌与开放接口均返回 404，写请求 Origin 校验不再为 note_pat_ 令牌开例外', async () => {
    const h = await makeHarness();
    const owner = await setupOwner(h);
    const endpoints: Array<[string, string, string | undefined]> = [
      ['GET', '/api/v1/tokens', undefined],
      ['POST', '/api/v1/tokens', '{}'],
      ['DELETE', '/api/v1/tokens/some-id', undefined],
      ['POST', '/api/v1/capture', JSON.stringify({ text: '卡片' })],
      ['GET', '/api/v1/notes/recent', undefined],
    ];
    for (const [method, path, body] of endpoints) {
      const res = await h.request(path, { method, token: owner.token, ...(body !== undefined ? { body } : {}) });
      expect(res.status, `${method} ${path}`).toBe(404);
    }
    const patWrite = await h.app.fetch(
      new Request('https://note.test/api/v1/capture', {
        method: 'POST',
        headers: {
          'x-note-protocol': '3',
          'content-type': 'application/json',
          authorization: 'Bearer note_pat_deadbeef',
        },
        body: JSON.stringify({ text: '卡片' }),
      }),
      h.env,
    );
    expect(patWrite.status).toBe(403);
    const patRead = await h.app.fetch(
      new Request('https://note.test/api/v1/notes/recent', {
        headers: { 'x-note-protocol': '3', authorization: 'Bearer note_pat_deadbeef' },
      }),
      h.env,
    );
    expect(patRead.status).toBe(404);
  });
});

describe('通行密钥下线（ADR-0038）', () => {
  it('所有 Passkey 注册、登录与管理接口均返回 404', async () => {
    const h = await makeHarness();
    const owner = await setupOwner(h);
    const paths: Array<[string, string]> = [
      ['POST', '/api/v1/auth/passkey/register/options'],
      ['POST', '/api/v1/auth/passkey/register/verify'],
      ['POST', '/api/v1/auth/passkey/login/options'],
      ['POST', '/api/v1/auth/passkey/login/verify'],
      ['GET', '/api/v1/auth/passkeys'],
      ['DELETE', '/api/v1/auth/passkeys/some-credential'],
    ];
    for (const [method, path] of paths) {
      const res = await h.request(path, { method, token: owner.token, ...(method === 'POST' ? { body: '{}' } : {}) });
      expect(res.status, `${method} ${path}`).toBe(404);
    }
  });
});
