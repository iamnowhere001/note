/** 账号 / 会话 / 设备（v3.0 §5.7 / ADR-0025）：服务端用 PBKDF2-SHA256 哈希密码，只存会话 token 的 SHA-256 */
import { uuidv7 } from '@note/core';
import { z } from 'zod';
import {
  SESSION_TTL_MS,
  nowOf,
  type D1PreparedStatement,
  type D1Database,
  type Env,
  type R2BucketLike,
} from './types.ts';
import { storeOf } from './storage.ts';
import { isSha256Hex, json, randomToken, sha256Hex, timingSafeEqualStr } from './util.ts';

export interface AccountRow {
  id: number;
  email: string;
  auth_salt: string;
  auth_kdf: string;
  auth_key_hash: string;
  created_at: number;
}

export interface DeviceRow {
  id: string;
  name: string;
  platform: string;
  last_seen_at: number | null;
  last_cursor: number;
  created_at: number;
  revoked_at: number | null;
}

export interface SessionRow {
  id: string;
  device_id: string;
  token_hash: string;
  expires_at: number;
  created_at: number;
  last_used_at: number | null;
  refreshed_at: number | null;
  revoked_at: number | null;
}

export interface AuthContext {
  account: AccountRow;
  device: DeviceRow;
  session: SessionRow;
}

export const deviceSchema = z.object({
  id: z.string().min(8).max(64),
  name: z.string().min(1).max(64),
  platform: z.string().min(1).max(32),
});

export const passwordString = z.string().min(12, '密码至少 12 位').max(256);

export const setupSchema = z.object({
  setupToken: z.string().min(1).max(256).optional(),
  email: z.email(),
  password: passwordString,
  device: deviceSchema,
  channel: z.enum(['web', 'desktop']).default('desktop'),
});

export const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1).max(256),
  device: deviceSchema,
  channel: z.enum(['web', 'desktop']).default('desktop'),
});

export const changePasswordSchema = z.object({
  newPassword: passwordString,
});

export const deleteAccountSchema = z.object({
  confirm: z.literal('DELETE'),
  password: z.string().min(1).max(256),
});

/** Web 渠道写 HttpOnly Cookie、响应体不返回 token；桌面端返回 Bearer token */
export function sessionResponse(
  channel: 'web' | 'desktop',
  token: string,
  extra: Record<string, unknown>,
): Response {
  if (channel === 'web') {
    return json(extra, 200, { 'set-cookie': setSessionCookie(token, Math.floor(SESSION_TTL_MS / 1000)) });
  }
  return json({ ...extra, token });
}

/** 账号可用于初始化/登录：不存在，或凭据已被 recovery:owner 清空 */
export function accountNeedsSetup(account: AccountRow | null): boolean {
  return account === null || account.auth_key_hash === '';
}

export async function getAccount(db: D1Database): Promise<AccountRow | null> {
  return db.prepare('SELECT * FROM account WHERE id = 1').first<AccountRow>();
}

export function setSessionCookie(token: string, maxAgeSec: number): string {
  return `note_session=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAgeSec}`;
}

export function clearSessionCookie(): string {
  return 'note_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0';
}

export async function createSession(
  db: D1Database,
  deviceId: string,
  now: number,
): Promise<{ sessionId: string; token: string; expiresAt: number }> {
  const sessionId = uuidv7(now);
  const token = randomToken(32);
  const tokenHash = await sha256Hex(token);
  const expiresAt = now + SESSION_TTL_MS;
  await db
    .prepare(
      'INSERT INTO sessions (id, device_id, token_hash, expires_at, created_at, last_used_at, refreshed_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
    .bind(sessionId, deviceId, tokenHash, expiresAt, now, now, now)
    .run();
  return { sessionId, token, expiresAt };
}

export async function upsertDevice(db: D1Database, device: z.infer<typeof deviceSchema>, now: number): Promise<void> {
  await db
    .prepare(
      `INSERT INTO devices (id, name, platform, last_seen_at, last_cursor, created_at)
       VALUES (?, ?, ?, ?, 0, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, platform = excluded.platform, last_seen_at = excluded.last_seen_at, revoked_at = NULL`,
    )
    .bind(device.id, device.name, device.platform, now, now)
    .run();
}

export function readToken(request: Request): { token: string; fromCookie: boolean } | null {
  const auth = request.headers.get('authorization');
  if (auth && /^Bearer\s+/i.test(auth)) {
    return { token: auth.replace(/^Bearer\s+/i, '').trim(), fromCookie: false };
  }
  const cookie = request.headers.get('cookie') ?? '';
  const match = /(?:^|;\s*)note_session=([^;]+)/.exec(cookie);
  if (match && match[1]) {
    try {
      return { token: decodeURIComponent(match[1]), fromCookie: true };
    } catch {
      // 畸形百分号编码的 Cookie 按未登录处理，不能让鉴权抛 500
      return null;
    }
  }
  return null;
}

interface AuthJoinRow {
  s_id: string;
  s_device_id: string;
  s_token_hash: string;
  s_expires_at: number;
  s_created_at: number;
  s_last_used_at: number | null;
  s_refreshed_at: number | null;
  s_revoked_at: number | null;
  d_id: string | null;
  d_name: string | null;
  d_platform: string | null;
  d_last_seen_at: number | null;
  d_last_cursor: number | null;
  d_created_at: number | null;
  d_revoked_at: number | null;
  a_id: number | null;
  a_email: string | null;
  a_auth_salt: string | null;
  a_auth_kdf: string | null;
  a_auth_key_hash: string | null;
  a_created_at: number | null;
}

const AUTH_JOIN_SQL = `SELECT
  s.id AS s_id, s.device_id AS s_device_id, s.token_hash AS s_token_hash, s.expires_at AS s_expires_at,
  s.created_at AS s_created_at, s.last_used_at AS s_last_used_at, s.refreshed_at AS s_refreshed_at, s.revoked_at AS s_revoked_at,
  d.id AS d_id, d.name AS d_name, d.platform AS d_platform, d.last_seen_at AS d_last_seen_at,
  d.last_cursor AS d_last_cursor, d.created_at AS d_created_at, d.revoked_at AS d_revoked_at,
  a.id AS a_id, a.email AS a_email, a.auth_salt AS a_auth_salt, a.auth_kdf AS a_auth_kdf,
  a.auth_key_hash AS a_auth_key_hash, a.created_at AS a_created_at
FROM sessions s
JOIN devices d ON d.id = s.device_id
JOIN account a ON a.id = 1
WHERE s.token_hash = ?`;

export async function authenticate(env: Env, request: Request): Promise<AuthContext | null> {
  const t = readToken(request);
  if (!t) return null;
  const tokenHash = await sha256Hex(t.token);
  // 一次 JOIN 取齐会话/设备/账号，避免每个已鉴权请求串行 3 次 D1 往返
  const row = await env.DB.prepare(AUTH_JOIN_SQL).bind(tokenHash).first<AuthJoinRow>();
  if (!row || row.s_revoked_at !== null) return null;
  const now = nowOf(env);
  if (row.s_expires_at <= now) return null;
  if (
    row.d_id === null || row.d_name === null || row.d_platform === null || row.d_last_cursor === null ||
    row.d_created_at === null || row.d_revoked_at !== null
  ) {
    return null;
  }
  if (
    row.a_id === null || row.a_email === null || row.a_auth_salt === null || row.a_auth_kdf === null ||
    row.a_auth_key_hash === null || row.a_created_at === null
  ) {
    return null;
  }
  const session: SessionRow = {
    id: row.s_id,
    device_id: row.s_device_id,
    token_hash: row.s_token_hash,
    expires_at: row.s_expires_at,
    created_at: row.s_created_at,
    last_used_at: row.s_last_used_at,
    refreshed_at: row.s_refreshed_at,
    revoked_at: row.s_revoked_at,
  };
  const device: DeviceRow = {
    id: row.d_id,
    name: row.d_name,
    platform: row.d_platform,
    last_seen_at: row.d_last_seen_at,
    last_cursor: row.d_last_cursor,
    created_at: row.d_created_at,
    revoked_at: row.d_revoked_at,
  };
  const account: AccountRow = {
    id: row.a_id,
    email: row.a_email,
    auth_salt: row.a_auth_salt,
    auth_kdf: row.a_auth_kdf,
    auth_key_hash: row.a_auth_key_hash,
    created_at: row.a_created_at,
  };
  // 滑动过期：每天最多写一次 D1
  if (session.refreshed_at === null || now - session.refreshed_at > 24 * 60 * 60 * 1000) {
    const expiresAt = now + SESSION_TTL_MS;
    await env.DB.prepare('UPDATE sessions SET refreshed_at = ?, last_used_at = ?, expires_at = ? WHERE id = ?')
      .bind(now, now, expiresAt, session.id)
      .run();
    session.refreshed_at = now;
    session.last_used_at = now;
    session.expires_at = expiresAt;
  }
  return { account, device, session };
}

export async function deleteAllCloudData(env: Env, files: R2BucketLike = storeOf(env), now = nowOf(env)): Promise<void> {
  // 先删对象（R2 或 D1 分块），再清 D1
  for (const prefix of ['a/', 'backups/']) {
    let cursor: string | undefined;
    for (let guard = 0; guard < 1000; guard += 1) {
      const page = await files.list({ prefix, limit: 500, ...(cursor ? { cursor } : {}) });
      const keys = page.objects.map((o) => o.key);
      if (keys.length > 0) await files.delete(keys);
      if (!page.truncated || !page.cursor) break;
      cursor = page.cursor;
    }
  }
  const tables = [
    'passkeys',
    'pair_tokens',
    'webauthn_challenges',
    'api_tokens',
    'sessions',
    'devices',
    'knowledge_bases',
    'docs',
    'notes',
    'note_revisions',
    'changes',
    'mutation_results',
    'attachments',
    'blobs',
    'setup_state',
    'settings',
    'account',
  ];
  const st: D1PreparedStatement[] = tables.map((t) => env.DB.prepare(`DELETE FROM ${t}`));
  st.push(env.DB.prepare('DELETE FROM sqlite_sequence WHERE name = ?').bind('changes'));
  await env.DB.batch(st);
  void now;
}

export function isValidAuthKeyHash(hash: string): boolean {
  return isSha256Hex(hash);
}

export { timingSafeEqualStr };
