/** 登录失败限流（ADR-0062）：按来源 IP 在 setup_state 记录 15 分钟窗口内的失败次数，不改 schema。 */
import { LOGIN_FAILURE_LIMIT, LOGIN_FAILURE_WINDOW_MS, type Env } from './types.ts';

const KEY_PREFIX = 'login_rl:';

interface StateRow {
  v: string;
}

function keyOf(request: Request): string {
  const ip = request.headers.get('cf-connecting-ip') ?? 'local';
  return `${KEY_PREFIX}${ip}`;
}

function parseState(raw: string | undefined, now: number): { windowStart: number; count: number } {
  if (!raw) return { windowStart: now, count: 0 };
  const [ws, c] = raw.split(':').map(Number);
  const windowStart = Number.isFinite(ws) ? (ws as number) : 0;
  const count = Number.isFinite(c) ? (c as number) : 0;
  if (windowStart > now || now - windowStart >= LOGIN_FAILURE_WINDOW_MS) return { windowStart: now, count: 0 };
  return { windowStart, count };
}

async function readState(env: Env, key: string, now: number): Promise<{ windowStart: number; count: number }> {
  const row = await env.DB.prepare('SELECT v FROM setup_state WHERE k = ?').bind(key).first<StateRow>();
  return parseState(row?.v, now);
}

export async function loginGate(
  env: Env,
  request: Request,
  now: number,
): Promise<{ ok: true } | { ok: false; retryAfter: number }> {
  const state = await readState(env, keyOf(request), now);
  if (state.count < LOGIN_FAILURE_LIMIT) return { ok: true };
  return {
    ok: false,
    retryAfter: Math.max(1, Math.ceil((state.windowStart + LOGIN_FAILURE_WINDOW_MS - now) / 1000)),
  };
}

export async function recordLoginFailure(env: Env, request: Request, now: number): Promise<void> {
  const key = keyOf(request);
  const state = await readState(env, key, now);
  await env.DB.prepare('INSERT OR REPLACE INTO setup_state (k, v) VALUES (?, ?)')
    .bind(key, `${state.windowStart}:${state.count + 1}`)
    .run();
}

export async function clearLoginFailures(env: Env, request: Request): Promise<void> {
  await env.DB.prepare('DELETE FROM setup_state WHERE k = ?').bind(keyOf(request)).run();
}
