/** 账号 / 会话 / 设备（v3.0 §5.7）：客户端派生 authKey，服务端只存 SHA-256(authKey) 与 SHA-256(token) */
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
import { isSha256Hex, randomToken, sha256Hex, timingSafeEqualStr } from './util.ts';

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

export const setupSchema = z.object({
  setupToken: z.string().min(1),
  email: z.email(),
  salt: z.string().min(8).max(128),
  kdf: z.string().min(2).max(512),
  authKey: z.string().min(32).max(256),
  device: deviceSchema,
  channel: z.enum(['web', 'desktop']).default('desktop'),
});

export const loginSchema = z.object({
  email: z.email(),
  authKey: z.string().min(32).max(256),
  device: deviceSchema,
  channel: z.enum(['web', 'desktop']).default('desktop'),
});

export const passwordSchema = z.object({
  newSalt: z.string().min(8).max(128),
  newKdf: z.string().min(2).max(512),
  newAuthKey: z.string().min(32).max(256),
});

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

export async function authenticate(env: Env, request: Request): Promise<AuthContext | null> {
  const t = readToken(request);
  if (!t) return null;
  const tokenHash = await sha256Hex(t.token);
  const row = await env.DB.prepare('SELECT * FROM sessions WHERE token_hash = ?').bind(tokenHash).first<SessionRow>();
  if (!row || row.revoked_at !== null) return null;
  const now = nowOf(env);
  if (row.expires_at <= now) return null;
  const device = await env.DB.prepare('SELECT * FROM devices WHERE id = ?').bind(row.device_id).first<DeviceRow>();
  if (!device || device.revoked_at !== null) return null;
  const account = await getAccount(env.DB);
  if (!account) return null;
  // 滑动过期：每天最多写一次 D1
  if (row.refreshed_at === null || now - row.refreshed_at > 24 * 60 * 60 * 1000) {
    const expiresAt = now + SESSION_TTL_MS;
    await env.DB.prepare('UPDATE sessions SET refreshed_at = ?, last_used_at = ?, expires_at = ? WHERE id = ?')
      .bind(now, now, expiresAt, row.id)
      .run();
    row.refreshed_at = now;
    row.last_used_at = now;
    row.expires_at = expiresAt;
  }
  return { account, device, session: row };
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
    'webauthn_challenges',
    'api_tokens',
    'sessions',
    'devices',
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
