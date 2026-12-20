/**
 * Passkey（WebAuthn）注册 / 免密登录（M7-04 / ADR-0013）：
 * 挑战一次性（webauthn_challenges，5 分钟过期）；私钥只在认证器里，服务端只存公钥（COSO JWK x/y）；
 * 登录成功后与密码登录走同一套设备登记 + 会话签发（Web Cookie / 桌面 Bearer）；密码登录保持不动。
 */
import { z } from 'zod';
import { createSession, deviceSchema, getAccount, setSessionCookie, upsertDevice, type AuthContext } from './auth.ts';
import {
  CHALLENGE_TTL_MS,
  MAX_PASSKEYS,
  SESSION_TTL_MS,
  nowOf,
  type Env,
} from './types.ts';
import { base64UrlEncode, errorJson, json, randomToken } from './util.ts';
import { readClientData, verifyAssertion, verifyRegistration, type PublicKeyJwk } from './webauthn.ts';

interface PasskeyRow {
  id: string;
  name: string;
  public_key: string;
  sign_count: number;
  transports: string;
  created_at: number;
  last_used_at: number | null;
}

interface ChallengeRow {
  challenge: string;
  kind: string;
  expires_at: number;
}

function verifyContext(env: Env, request: Request): { rpId: string; origins: string[] } {
  const url = new URL(request.url);
  const extras = (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  return { rpId: url.hostname, origins: [url.origin, ...extras] };
}

function parseTransports(raw: string): string[] {
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** 取出并立即作废（单次使用）挑战；kind 不符或过期返回 null */
async function consumeChallenge(env: Env, challenge: string, kind: 'register' | 'login'): Promise<boolean> {
  const now = nowOf(env);
  const row = await env.DB.prepare('SELECT challenge, kind, expires_at FROM webauthn_challenges WHERE challenge = ?')
    .bind(challenge)
    .first<ChallengeRow>();
  if (!row) return false;
  await env.DB.prepare('DELETE FROM webauthn_challenges WHERE challenge = ?').bind(challenge).run();
  return row.kind === kind && row.expires_at > now;
}

async function issueChallenge(env: Env, kind: 'register' | 'login'): Promise<string> {
  const now = nowOf(env);
  const challenge = randomToken(32);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM webauthn_challenges WHERE expires_at <= ?').bind(now),
    env.DB.prepare('INSERT INTO webauthn_challenges (challenge, kind, expires_at, created_at) VALUES (?, ?, ?, ?)').bind(
      challenge,
      kind,
      now + CHALLENGE_TTL_MS,
      now,
    ),
  ]);
  return challenge;
}

/** 注册选项（需已登录）：给当前账号创建 Passkey；排除已登记的凭证 */
export async function handleRegisterOptions(env: Env, request: Request, auth: AuthContext): Promise<Response> {
  const { rpId } = verifyContext(env, request);
  const challenge = await issueChallenge(env, 'register');
  const rows = await env.DB.prepare('SELECT id, transports FROM passkeys ORDER BY created_at ASC').all<{ id: string; transports: string }>();
  const userHandle = base64UrlEncode(new TextEncoder().encode('note-owner'));
  return json({
    challenge,
    rpId,
    rpName: 'note',
    timeout: 60_000,
    user: { id: userHandle, name: auth.account.email, displayName: auth.account.email },
    excludeCredentials: rows.results.map((r) => ({ id: r.id, type: 'public-key', transports: parseTransports(r.transports) })),
  });
}

const registerSchema = z.object({
  id: z.string().min(1).max(512),
  clientDataJSON: z.string().min(1).max(8192),
  attestationObject: z.string().min(1).max(32768),
  name: z.string().trim().min(1).max(40).optional(),
  transports: z.array(z.string().min(1).max(20)).max(5).optional(),
});

export async function handleRegisterVerify(env: Env, request: Request, body: unknown): Promise<Response> {
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) return errorJson(400, 'bad_request', 'Passkey 注册信息不完整');
  const clientBytes = decodeField(parsed.data.clientDataJSON);
  const attBytes = decodeField(parsed.data.attestationObject);
  if (!clientBytes || !attBytes) return errorJson(400, 'bad_request', 'Passkey 注册数据无法解码');
  const client = readClientData(clientBytes);
  if (!client) return errorJson(400, 'bad_request', 'Passkey 注册数据无法解析');
  if (!(await consumeChallenge(env, client.challenge, 'register'))) {
    return errorJson(400, 'challenge_invalid', 'Passkey 注册请求已过期，请重新添加');
  }
  const { rpId, origins } = verifyContext(env, request);
  const result = await verifyRegistration({ clientDataJSON: clientBytes, attestationObject: attBytes, challenge: client.challenge, rpId, origins });
  if (!result.ok) return errorJson(400, 'passkey_invalid', `Passkey 校验失败：${result.reason}`);
  if (result.credentialId !== parsed.data.id) return errorJson(400, 'passkey_invalid', 'Passkey 凭证 ID 不一致');

  const existing = await env.DB.prepare('SELECT id FROM passkeys WHERE id = ?').bind(result.credentialId).first();
  if (existing) return errorJson(409, 'passkey_exists', '这个 Passkey 已经添加过了');
  const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM passkeys').first<{ n: number }>();
  if ((count?.n ?? 0) >= MAX_PASSKEYS) {
    return errorJson(409, 'too_many_passkeys', `最多同时保留 ${MAX_PASSKEYS} 个 Passkey，请先移除不用的。`);
  }
  const now = nowOf(env);
  const name = parsed.data.name ?? '我的 Passkey';
  const transports = parsed.data.transports ?? [];
  await env.DB.prepare(
    'INSERT INTO passkeys (id, name, public_key, sign_count, transports, created_at, last_used_at) VALUES (?, ?, ?, ?, ?, ?, NULL)',
  )
    .bind(result.credentialId, name, JSON.stringify(result.publicKey), result.signCount, JSON.stringify(transports), now)
    .run();
  return json({ ok: true, passkey: { id: result.credentialId, name, createdAt: now, lastUsedAt: null, transports } }, 201);
}

function decodeField(value: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  const pad = value.length % 4 === 0 ? '' : '='.repeat(4 - (value.length % 4));
  try {
    const bin = atob(value.replace(/-/g, '+').replace(/_/g, '/') + pad);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

/** 登录选项（免鉴权 + Origin 校验）：单实例单账号，无需输入邮箱，直接列出可用凭证 */
export async function handleLoginOptions(env: Env, request: Request): Promise<Response> {
  const rows = await env.DB.prepare('SELECT id, transports FROM passkeys ORDER BY created_at ASC').all<{ id: string; transports: string }>();
  if (rows.results.length === 0) {
    return errorJson(404, 'passkey_none', '这台服务器还没有添加 Passkey，请先用密码登录后到设置里添加。');
  }
  const { rpId } = verifyContext(env, request);
  const challenge = await issueChallenge(env, 'login');
  return json({
    challenge,
    rpId,
    timeout: 60_000,
    userVerification: 'preferred',
    allowCredentials: rows.results.map((r) => ({ id: r.id, type: 'public-key', transports: parseTransports(r.transports) })),
  });
}

const loginSchema = z.object({
  id: z.string().min(1).max(512),
  clientDataJSON: z.string().min(1).max(8192),
  authenticatorData: z.string().min(1).max(8192),
  signature: z.string().min(1).max(2048),
  device: deviceSchema,
  channel: z.enum(['web', 'desktop']).default('web'),
});

export async function handleLoginVerify(env: Env, request: Request, body: unknown): Promise<Response> {
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) return errorJson(400, 'bad_request', 'Passkey 登录信息不完整');
  const clientBytes = decodeField(parsed.data.clientDataJSON);
  const authBytes = decodeField(parsed.data.authenticatorData);
  const sigBytes = decodeField(parsed.data.signature);
  if (!clientBytes || !authBytes || !sigBytes) return errorJson(400, 'bad_request', 'Passkey 登录数据无法解码');
  const client = readClientData(clientBytes);
  if (!client) return errorJson(400, 'bad_request', 'Passkey 登录数据无法解析');
  if (!(await consumeChallenge(env, client.challenge, 'login'))) {
    return errorJson(400, 'challenge_invalid', 'Passkey 登录请求已过期，请重试');
  }
  const row = await env.DB.prepare('SELECT * FROM passkeys WHERE id = ?').bind(parsed.data.id).first<PasskeyRow>();
  if (!row) return errorJson(401, 'passkey_failed', 'Passkey 校验失败，请重试或改用密码登录');
  let publicKey: PublicKeyJwk;
  try {
    publicKey = JSON.parse(row.public_key) as PublicKeyJwk;
  } catch {
    return errorJson(401, 'passkey_failed', 'Passkey 校验失败，请重试或改用密码登录');
  }
  const { rpId, origins } = verifyContext(env, request);
  const result = await verifyAssertion({
    clientDataJSON: clientBytes,
    authenticatorData: authBytes,
    signature: sigBytes,
    publicKey,
    storedSignCount: row.sign_count,
    challenge: client.challenge,
    rpId,
    origins,
  });
  if (!result.ok) return errorJson(401, 'passkey_failed', 'Passkey 校验失败，请重试或改用密码登录');

  const account = await getAccount(env.DB);
  if (!account) return errorJson(401, 'passkey_failed', '这台服务器还没有账号');
  const now = nowOf(env);
  await env.DB.prepare('UPDATE passkeys SET sign_count = ?, last_used_at = ? WHERE id = ?').bind(result.newSignCount, now, row.id).run();
  await upsertDevice(env.DB, parsed.data.device, now);
  const session = await createSession(env.DB, parsed.data.device.id, now);
  const extra = { ok: true, deviceId: parsed.data.device.id, expiresAt: session.expiresAt, email: account.email };
  if (parsed.data.channel === 'web') {
    return json(extra, 200, { 'set-cookie': setSessionCookie(session.token, Math.floor(SESSION_TTL_MS / 1000)) });
  }
  return json({ ...extra, token: session.token });
}

export async function handleListPasskeys(env: Env): Promise<Response> {
  const rows = await env.DB.prepare('SELECT id, name, created_at, last_used_at, transports FROM passkeys ORDER BY created_at ASC').all<{
    id: string;
    name: string;
    created_at: number;
    last_used_at: number | null;
    transports: string;
  }>();
  return json({
    passkeys: rows.results.map((r) => ({
      id: r.id,
      name: r.name,
      createdAt: r.created_at,
      lastUsedAt: r.last_used_at,
      transports: parseTransports(r.transports),
    })),
  });
}

export async function handleDeletePasskey(env: Env, id: string): Promise<Response> {
  const res = await env.DB.prepare('DELETE FROM passkeys WHERE id = ?').bind(id).run();
  if (res.meta.changes === 0) return errorJson(404, 'not_found', '没有这个 Passkey');
  return json({ ok: true });
}