import { createHash, randomBytes } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { rawGet } from './test/node-d1.ts';
import { OWNER_PASSWORD, makeHarness, setupOwner, type Harness } from './test/harness.ts';
import { base64UrlDecode, base64UrlEncode } from './util.ts';

const ORIGIN = 'https://note.test';
const RP_ID = 'note.test';
const enc = new TextEncoder();

// ---------- 测试侧的最小 CBOR 编码器（只用来合成认证器数据） ----------
type Bytes = number[];
function head(major: number, len: number): Bytes {
  const m = major << 5;
  if (len < 24) return [m | len];
  if (len < 256) return [m | 24, len];
  if (len < 65536) return [m | 25, len >> 8, len & 0xff];
  return [m | 26, (len >>> 24) & 0xff, (len >>> 16) & 0xff, (len >>> 8) & 0xff, len & 0xff];
}
const encUint = (n: number): Bytes => head(0, n);
const encNeg = (n: number): Bytes => head(1, -1 - n);
const encBytes = (b: Uint8Array): Bytes => [...head(2, b.length), ...b];
const encText = (s: string): Bytes => {
  const b = enc.encode(s);
  return [...head(3, b.length), ...b];
};
const encMap = (pairs: Array<[Bytes, Bytes]>): Uint8Array => {
  const out: Bytes = [...head(5, pairs.length)];
  for (const [k, v] of pairs) out.push(...k, ...v);
  return Uint8Array.from(out);
};

function sha256(data: Uint8Array | string): Uint8Array {
  return new Uint8Array(createHash('sha256').update(data).digest());
}
function u32(n: number): Bytes {
  return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
}
function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
function rawToDer(raw: Uint8Array): Uint8Array {
  const int = (part: Uint8Array): Bytes => {
    let i = 0;
    while (i < part.length - 1 && part[i] === 0) i += 1;
    let v = [...part.slice(i)];
    if ((v[0]! & 0x80) !== 0) v = [0, ...v];
    return [0x02, v.length, ...v];
  };
  const body = [...int(raw.slice(0, 32)), ...int(raw.slice(32))];
  return Uint8Array.from([0x30, body.length, ...body]);
}

interface Authenticator {
  jwk: { x: string; y: string };
  privateKey: CryptoKey;
  credId: Uint8Array;
}

async function newAuthenticator(): Promise<Authenticator> {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as unknown as {
    privateKey: CryptoKey;
    publicKey: CryptoKey;
  };
  const jwk = (await crypto.subtle.exportKey('jwk', pair.publicKey)) as { x: string; y: string };
  return { jwk, privateKey: pair.privateKey, credId: new Uint8Array(randomBytes(32)) };
}

function coseKey(auth: Authenticator): Uint8Array {
  const x = base64UrlDecode(auth.jwk.x)!;
  const y = base64UrlDecode(auth.jwk.y)!;
  return encMap([
    [encUint(1), encUint(2)],
    [encUint(3), encNeg(-7)],
    [encNeg(-1), encUint(1)],
    [encNeg(-2), encBytes(x)],
    [encNeg(-3), encBytes(y)],
  ]);
}

function registerAuthData(auth: Authenticator, over: { rpId?: string; flags?: number; signCount?: number } = {}): Uint8Array {
  const rpId = over.rpId ?? RP_ID;
  const flags = over.flags ?? 0x41; // UP | AT
  return concat(
    sha256(rpId),
    Uint8Array.from([flags]),
    Uint8Array.from(u32(over.signCount ?? 0)),
    new Uint8Array(16), // aaguid
    Uint8Array.from([0, auth.credId.length]),
    auth.credId,
    coseKey(auth),
  );
}

function registerBody(auth: Authenticator, challenge: string, over: { origin?: string; rpId?: string; fmt?: string; type?: string; flags?: number } = {}) {
  const clientData = enc.encode(JSON.stringify({ type: over.type ?? 'webauthn.create', challenge, origin: over.origin ?? ORIGIN }));
  const attObj = encMap([
    [encText('fmt'), encText(over.fmt ?? 'none')],
    [encText('attStmt'), [...encMap([])]],
    [encText('authData'), encBytes(registerAuthData(auth, { rpId: over.rpId, flags: over.flags }))],
  ]);
  return { id: base64UrlEncode(auth.credId), clientDataJSON: base64UrlEncode(clientData), attestationObject: base64UrlEncode(attObj), name: 'MacBook Touch ID' };
}

async function assertionBody(
  auth: Authenticator,
  challenge: string,
  over: { signCount?: number; origin?: string; rpId?: string; type?: string; tamper?: boolean } = {},
): Promise<Record<string, unknown>> {
  const clientData = enc.encode(JSON.stringify({ type: over.type ?? 'webauthn.get', challenge, origin: over.origin ?? ORIGIN }));
  const authData = concat(
    sha256(over.rpId ?? RP_ID),
    Uint8Array.from([0x05]), // UP | UV
    Uint8Array.from(u32(over.signCount ?? 0)),
  );
  const clientHash = sha256(clientData);
  const signed = concat(authData, clientHash);
  const rawSig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, auth.privateKey, signed as unknown as ArrayBuffer));
  let der = rawToDer(rawSig);
  if (over.tamper) {
    der = Uint8Array.from(der);
    der[der.length - 1] = (der[der.length - 1] ?? 0) ^ 0x01;
  }
  return {
    id: base64UrlEncode(auth.credId),
    clientDataJSON: base64UrlEncode(clientData),
    authenticatorData: base64UrlEncode(authData),
    signature: base64UrlEncode(der),
    device: { id: `passkey-web-${Math.random().toString(36).slice(2, 8)}`, name: 'Safari', platform: 'web' },
    channel: 'web',
  };
}

describe('Passkey 注册与免密登录（M7-04 / ADR-0013）', () => {
  let h: Harness;
  let owner: { token: string; deviceId: string };
  let auth: Authenticator;

  async function register(a: Authenticator, name = 'MacBook Touch ID'): Promise<Response> {
    const opts = (await (await h.request('/api/v1/auth/passkey/register/options', { method: 'POST', token: owner.token })).json()) as { challenge: string };
    const body = { ...registerBody(a, opts.challenge), name };
    return h.request('/api/v1/auth/passkey/register/verify', { method: 'POST', token: owner.token, body: JSON.stringify(body) });
  }

  beforeAll(async () => {
    h = await makeHarness();
    owner = await setupOwner(h);
    auth = await newAuthenticator();
  });

  it('选项接口：注册需登录；登录选项免登录但受 Origin 校验约束，没登记过 Passkey 时返回 404', async () => {
    expect((await h.request('/api/v1/auth/passkey/register/options', { method: 'POST' })).status).toBe(401);
    expect((await h.request('/api/v1/auth/passkeys')).status).toBe(401);

    const opts = await h.request('/api/v1/auth/passkey/register/options', { method: 'POST', token: owner.token });
    expect(opts.status).toBe(200);
    const o = (await opts.json()) as { challenge: string; rpId: string; user: { name: string }; excludeCredentials: unknown[] };
    expect(o.rpId).toBe(RP_ID);
    expect(o.challenge.length).toBeGreaterThanOrEqual(32);
    expect(o.user.name).toBe('owner@example.com');
    expect(o.excludeCredentials).toEqual([]);
    expect(rawGet<{ n: number }>(h.db, "SELECT COUNT(*) AS n FROM webauthn_challenges WHERE kind = 'register'")?.n).toBe(1);

    const noPasskeys = await h.request('/api/v1/auth/passkey/login/options', { method: 'POST' });
    expect(noPasskeys.status).toBe(404);
    expect(await noPasskeys.json()).toMatchObject({ error: 'passkey_none' });

    // 免鉴权接口缺少 Origin → 403（写请求 Origin 校验仍生效）
    const noOrigin = await h.app.fetch(
      new Request('https://note.test/api/v1/auth/passkey/login/options', { method: 'POST', headers: { 'x-note-protocol': '3' } }),
      h.env,
    );
    expect(noOrigin.status).toBe(403);
  });

  it('注册：合法 attestation(none) 成功；挑战一次性；重复凭证 409；坏参数逐项拒绝', async () => {
    const res = await register(auth);
    expect(res.status).toBe(201);
    const body = (await res.json()) as { ok: boolean; passkey: { id: string; name: string; signCount?: number } };
    expect(body.passkey.id).toBe(base64UrlEncode(auth.credId));
    expect(body.passkey.name).toBe('MacBook Touch ID');
    const row = rawGet<{ public_key: string; sign_count: number }>(h.db, 'SELECT public_key, sign_count FROM passkeys WHERE id = ?', body.passkey.id);
    expect(JSON.parse(row!.public_key)).toMatchObject({ x: expect.any(String), y: expect.any(String) });
    expect(row!.sign_count).toBe(0);

    const list = (await (await h.request('/api/v1/auth/passkeys', { token: owner.token })).json()) as { passkeys: Array<{ id: string; lastUsedAt: null }> };
    expect(list.passkeys).toHaveLength(1);
    expect(list.passkeys[0]!.lastUsedAt).toBeNull();
    // 后续注册选项会排除已登记凭证
    const opts = (await (await h.request('/api/v1/auth/passkey/register/options', { method: 'POST', token: owner.token })).json()) as {
      excludeCredentials: Array<{ id: string }>;
    };
    expect(opts.excludeCredentials.map((c) => c.id)).toEqual([body.passkey.id]);

    // 重复登记同一个凭证 → 409
    const dup = await register(auth);
    expect(dup.status).toBe(409);

    const other = await newAuthenticator();
    const freshChallenge = async (): Promise<string> =>
      ((await (await h.request('/api/v1/auth/passkey/register/options', { method: 'POST', token: owner.token })).json()) as { challenge: string }).challenge;
    const post = (payload: unknown) => h.request('/api/v1/auth/passkey/register/verify', { method: 'POST', token: owner.token, body: JSON.stringify(payload) });

    // 来源不匹配 / RP ID 不匹配 / 挑战不匹配 / 非 none 证明 / 缺 UP 标志 / 重放旧挑战
    expect((await post(registerBody(other, await freshChallenge(), { origin: 'https://evil.test' }))).status).toBe(400);
    expect((await post(registerBody(other, await freshChallenge(), { rpId: 'evil.test' }))).status).toBe(400);
    expect((await post(registerBody(other, 'not-the-challenge'))).status).toBe(400);
    expect((await post(registerBody(other, await freshChallenge(), { fmt: 'packed' }))).status).toBe(400);
    expect((await post(registerBody(other, await freshChallenge(), { flags: 0x40 }))).status).toBe(400);
    const usedChallenge = await freshChallenge();
    expect((await post(registerBody(other, usedChallenge))).status).toBe(201);
    expect((await post(registerBody(other, usedChallenge))).status).toBe(400);

    // 清理：删除后来登记的那个凭证，只保留主凭证
    const all = (await (await h.request('/api/v1/auth/passkeys', { token: owner.token })).json()) as { passkeys: Array<{ id: string }> };
    for (const p of all.passkeys) if (p.id !== base64UrlEncode(auth.credId)) {
      expect((await h.request(`/api/v1/auth/passkeys/${encodeURIComponent(p.id)}`, { method: 'DELETE', token: owner.token })).status).toBe(200);
    }
  });

  it('免密登录：断言验签通过后签发会话（Cookie 或桌面 Token），设备被登记，最后使用时间/计数更新', async () => {
    const optionsRes = await h.request('/api/v1/auth/passkey/login/options', { method: 'POST' });
    expect(optionsRes.status).toBe(200);
    const options = (await optionsRes.json()) as { challenge: string; rpId: string; allowCredentials: Array<{ id: string }> };
    expect(options.rpId).toBe(RP_ID);
    expect(options.allowCredentials.map((c) => c.id)).toContain(base64UrlEncode(auth.credId));

    const payload = await assertionBody(auth, options.challenge, { signCount: 1 });
    const login = await h.request('/api/v1/auth/passkey/login/verify', { method: 'POST', body: JSON.stringify(payload) });
    expect(login.status).toBe(200);
    const cookie = login.headers.get('set-cookie') ?? '';
    expect(cookie).toContain('note_session=');
    const body = (await login.json()) as { ok: boolean; deviceId: string; email: string; expiresAt: number; token?: string };
    expect(body.ok).toBe(true);
    expect(body.email).toBe('owner@example.com');
    expect(body.token).toBeUndefined();
    const me = await h.app.fetch(
      new Request('https://note.test/api/v1/me', { headers: { 'x-note-protocol': '3', cookie: cookie.split(';')[0]! } }),
      h.env,
    );
    expect(me.status).toBe(200);
    const row = rawGet<{ sign_count: number; last_used_at: number | null }>(h.db, 'SELECT sign_count, last_used_at FROM passkeys WHERE id = ?', base64UrlEncode(auth.credId));
    expect(row?.sign_count).toBe(1);
    expect(row?.last_used_at).not.toBeNull();
    expect(rawGet(h.db, 'SELECT 1 FROM devices WHERE id = ?', body.deviceId)).toBeDefined();

    // 桌面渠道返回 token 而不是 Cookie；同步型 Passkey 计数恒为 0（stored 0 → 0 允许）
    const options2 = (await (await h.request('/api/v1/auth/passkey/login/options', { method: 'POST' })).json()) as { challenge: string };
    const payload2 = await assertionBody(auth, options2.challenge, { signCount: 0 });
    const login2 = await h.request('/api/v1/auth/passkey/login/verify', { method: 'POST', body: JSON.stringify({ ...payload2, channel: 'desktop' }) });
    expect(login2.status).toBe(401); // 上一次计数 1，回退到 0 视为可疑
    const options3 = (await (await h.request('/api/v1/auth/passkey/login/options', { method: 'POST' })).json()) as { challenge: string };
    const payload3 = await assertionBody(auth, options3.challenge, { signCount: 2 });
    const login3 = await h.request('/api/v1/auth/passkey/login/verify', { method: 'POST', body: JSON.stringify({ ...payload3, channel: 'desktop' }) });
    expect(login3.status).toBe(200);
    const tb = (await login3.json()) as { token: string };
    expect(typeof tb.token).toBe('string');
    expect(tb.token.length).toBeGreaterThan(30);
  });

  it('登录拒绝：错误签名、错误来源、错误 RP ID、错误类型、重放旧挑战、未知凭证、已移除凭证', async () => {
    const getChallenge = async (): Promise<string> =>
      ((await (await h.request('/api/v1/auth/passkey/login/options', { method: 'POST' })).json()) as { challenge: string }).challenge;
    const verify = (payload: Record<string, unknown>) =>
      h.request('/api/v1/auth/passkey/login/verify', { method: 'POST', body: JSON.stringify(payload) });

    expect((await verify(await assertionBody(auth, await getChallenge(), { signCount: 10, tamper: true }))).status).toBe(401);
    expect((await verify(await assertionBody(auth, await getChallenge(), { signCount: 10, origin: 'https://evil.test' }))).status).toBe(401);
    expect((await verify(await assertionBody(auth, await getChallenge(), { signCount: 10, rpId: 'evil.test' }))).status).toBe(401);
    expect((await verify(await assertionBody(auth, await getChallenge(), { signCount: 10, type: 'webauthn.create' }))).status).toBe(401);
    const used = await assertionBody(auth, await getChallenge(), { signCount: 10 });
    expect((await verify(used)).status).toBe(200);
    expect((await verify(used)).status).toBe(400); // 挑战已作废
    const unknown = await assertionBody(auth, await getChallenge(), { signCount: 11 });
    expect((await verify({ ...unknown, id: 'bm90LWEtY3JlZGVudGlhbA' })).status).toBe(401);
    // 注册的挑战不能用于登录
    const regChallenge = ((await (await h.request('/api/v1/auth/passkey/register/options', { method: 'POST', token: owner.token })).json()) as { challenge: string }).challenge;
    expect((await verify(await assertionBody(auth, regChallenge, { signCount: 11 }))).status).toBe(400);
  });

  it('凭证上限 10 个；移除后不能再用且登录选项 404；删除账号清空 passkeys 与挑战', async () => {
    const extras: Authenticator[] = [];
    const current = rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM passkeys')!.n;
    for (let i = current; i < 10; i += 1) {
      const a = await newAuthenticator();
      extras.push(a);
      expect((await register(a, `额外 ${i}`)).status).toBe(201);
    }
    const eleventh = await newAuthenticator();
    const over = await register(eleventh, '第 11 个');
    expect(over.status).toBe(409);
    expect(await over.json()).toMatchObject({ error: 'too_many_passkeys' });

    const firstId = base64UrlEncode(auth.credId);
    expect((await h.request(`/api/v1/auth/passkeys/${encodeURIComponent(firstId)}`, { method: 'DELETE', token: owner.token })).status).toBe(200);
    expect((await h.request(`/api/v1/auth/passkeys/${encodeURIComponent(firstId)}`, { method: 'DELETE', token: owner.token })).status).toBe(404);
    const challenge = ((await (await h.request('/api/v1/auth/passkey/login/options', { method: 'POST' })).json()) as { challenge: string }).challenge;
    expect((await h.request('/api/v1/auth/passkey/login/verify', { method: 'POST', body: JSON.stringify(await assertionBody(auth, challenge, { signCount: 99 })) })).status).toBe(401);

    // 移除其余凭证 → 登录选项 404
    for (const a of [auth, ...extras]) {
      await h.request(`/api/v1/auth/passkeys/${encodeURIComponent(base64UrlEncode(a.credId))}`, { method: 'DELETE', token: owner.token });
    }
    expect((await h.request('/api/v1/auth/passkey/login/options', { method: 'POST' })).status).toBe(404);

    // 删除账号：用初始化时的密码确认后清空
    const a = await newAuthenticator();
    expect((await register(a, '删除前登记')).status).toBe(201);
    const ch = ((await (await h.request('/api/v1/auth/passkey/login/options', { method: 'POST' })).json()) as { challenge: string }).challenge;
    expect(ch.length).toBeGreaterThan(0);
    expect(rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM passkeys')?.n).toBe(1);
    const del = await h.request('/api/v1/account', {
      method: 'DELETE',
      token: owner.token,
      body: JSON.stringify({ confirm: 'DELETE', password: OWNER_PASSWORD }),
    });
    expect(del.status).toBe(200);
    expect(rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM passkeys')?.n).toBe(0);
    expect(rawGet<{ n: number }>(h.db, 'SELECT COUNT(*) AS n FROM webauthn_challenges')?.n).toBe(0);
  });

  it('迁移文件 0003_passkeys.sql 与 SERVER_MIGRATIONS 一致', async () => {
    const { readFileSync } = await import('node:fs');
    const { SERVER_MIGRATIONS } = await import('@note/db');
    const file = readFileSync(new URL('../migrations/0003_passkeys.sql', import.meta.url), 'utf8').trim();
    expect(SERVER_MIGRATIONS.find((m) => m.version === 3)?.sql.trim()).toBe(file);
  });
});