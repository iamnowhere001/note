/**
 * 一次性配对链接（M35-01 / ADR-0024）：
 * - POST /api/v1/pair/start（需会话鉴权）：生成 `note_pair_…` 明文只返回一次，库里只存 SHA-256；
 *   默认 10 分钟有效（PAIR_TTL_SECONDS 可配 300–3600），每设备每分钟最多 1 个，生成新链接会作废旧链接。
 * - POST /api/v1/pair/claim（免鉴权但限流）：校验哈希、未用、未过期后原子消费并签发会话（Cookie 或 Bearer）。
 */
import { uuidv7 } from '@note/core';
import { z } from 'zod';
import { deviceSchema, sessionResponse, type AuthContext } from './auth.ts';
import {
  PAIR_CLAIM_PER_MIN,
  PAIR_TTL_DEFAULT_MS,
  PAIR_TTL_MAX_MS,
  PAIR_TTL_MIN_MS,
  nowOf,
  type D1PreparedStatement,
  type Env,
} from './types.ts';
import { errorJson, json, randomToken, sha256Hex } from './util.ts';

export const PAIR_PREFIX = 'note_pair_';
const RATE_WINDOW_MS = 60_000;

export function pairTtlMs(env: Env): number {
  const raw = Number(env.PAIR_TTL_SECONDS);
  if (!Number.isFinite(raw) || raw <= 0) return PAIR_TTL_DEFAULT_MS;
  return Math.min(PAIR_TTL_MAX_MS, Math.max(PAIR_TTL_MIN_MS, Math.floor(raw * 1000)));
}

export async function handlePairStart(env: Env, request: Request, auth: AuthContext): Promise<Response> {
  const now = nowOf(env);
  const latest = await env.DB.prepare(
    'SELECT created_at FROM pair_tokens WHERE created_by_device_id = ? ORDER BY created_at DESC LIMIT 1',
  )
    .bind(auth.device.id)
    .first<{ created_at: number }>();
  if (latest && now - latest.created_at < RATE_WINDOW_MS) {
    const retryAfter = Math.max(1, Math.ceil((latest.created_at + RATE_WINDOW_MS - now) / 1000));
    return json(
      { error: 'rate_limited', message: `生成太频繁，请 ${retryAfter} 秒后再试。`, retryAfter },
      429,
      { 'retry-after': String(retryAfter) },
    );
  }
  const ttl = pairTtlMs(env);
  const token = `${PAIR_PREFIX}${randomToken(32)}`;
  const hash = await sha256Hex(token);
  const id = uuidv7(now);
  const expiresAt = now + ttl;
  // 生成新链接时立即作废该设备之前未使用的旧链接
  await env.DB.batch([
    env.DB.prepare(
      'UPDATE pair_tokens SET expires_at = ? WHERE created_by_device_id = ? AND used_at IS NULL AND expires_at > ?',
    ).bind(now, auth.device.id, now),
    env.DB.prepare(
      'INSERT INTO pair_tokens (id, token_hash, created_by_device_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)',
    ).bind(id, hash, auth.device.id, now, expiresAt),
  ]);
  const origin = new URL(request.url).origin;
  return json({ ok: true, token, link: `${origin}/pair#${encodeURIComponent(token)}`, expiresAt });
}

const claimSchema = z.object({
  token: z.string().min(16).max(256),
  device: deviceSchema,
  channel: z.enum(['web', 'desktop']).default('web'),
});

const INVALID_MESSAGE = '这个连接链接已失效或已被使用，请在原设备上重新生成。';

async function allowClaim(env: Env, request: Request, now: number): Promise<{ ok: true } | { ok: false; retryAfter: number }> {
  const ip = request.headers.get('cf-connecting-ip') ?? 'local';
  const key = `pair_rl:${ip}`;
  const row = await env.DB.prepare('SELECT v FROM setup_state WHERE k = ?').bind(key).first<{ v: string }>();
  let windowStart = 0;
  let count = 0;
  if (row) {
    const [ws, c] = row.v.split(':').map(Number);
    windowStart = Number.isFinite(ws) ? (ws as number) : 0;
    count = Number.isFinite(c) ? (c as number) : 0;
  }
  if (windowStart > now || now - windowStart >= RATE_WINDOW_MS) {
    windowStart = now;
    count = 0;
  }
  if (count >= PAIR_CLAIM_PER_MIN) {
    return { ok: false, retryAfter: Math.max(1, Math.ceil((windowStart + RATE_WINDOW_MS - now) / 1000)) };
  }
  await env.DB.prepare('INSERT OR REPLACE INTO setup_state (k, v) VALUES (?, ?)').bind(key, `${windowStart}:${count + 1}`).run();
  return { ok: true };
}

export async function handlePairClaim(env: Env, request: Request, body: unknown): Promise<Response> {
  const now = nowOf(env);
  const parsed = claimSchema.safeParse(body);
  if (!parsed.success) return errorJson(400, 'bad_request', '配对信息不完整');
  const gate = await allowClaim(env, request, now);
  if (!gate.ok) {
    return json(
      { error: 'rate_limited', message: '尝试次数过多，请稍后再试。', retryAfter: gate.retryAfter },
      429,
      { 'retry-after': String(gate.retryAfter) },
    );
  }
  const { token: pairToken, device, channel } = parsed.data;
  const tokenHash = await sha256Hex(pairToken);
  const row = await env.DB.prepare('SELECT id, expires_at, used_at FROM pair_tokens WHERE token_hash = ?')
    .bind(tokenHash)
    .first<{ id: string; expires_at: number; used_at: number | null }>();
  if (!row || row.used_at !== null || row.expires_at <= now) {
    return errorJson(400, 'pair_invalid', INVALID_MESSAGE);
  }

  const sessionId = uuidv7(now);
  const sessionToken = randomToken(32);
  const sessionTokenHash = await sha256Hex(sessionToken);
  const expiresAt = now + 90 * 24 * 60 * 60 * 1000;
  const st: D1PreparedStatement[] = [
    env.DB.prepare('UPDATE pair_tokens SET used_at = ?, used_by_device_id = ? WHERE id = ? AND used_at IS NULL AND expires_at > ?')
      .bind(now, device.id, row.id, now),
    env.DB.prepare(
      `INSERT INTO devices (id, name, platform, last_seen_at, last_cursor, created_at)
       VALUES (?, ?, ?, ?, 0, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, platform = excluded.platform, last_seen_at = excluded.last_seen_at, revoked_at = NULL`,
    ).bind(device.id, device.name, device.platform, now, now),
    env.DB.prepare(
      'INSERT INTO sessions (id, device_id, token_hash, expires_at, created_at, last_used_at, refreshed_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).bind(sessionId, device.id, sessionTokenHash, expiresAt, now, now, now),
  ];
  let res;
  try {
    res = await env.DB.batch(st);
  } catch {
    return errorJson(400, 'pair_invalid', INVALID_MESSAGE);
  }
  if (res[0]?.meta.changes !== 1) return errorJson(400, 'pair_invalid', INVALID_MESSAGE);
  return sessionResponse(channel, sessionToken, { ok: true, deviceId: device.id, expiresAt });
}
