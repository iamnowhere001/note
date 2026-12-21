/**
 * 一键部署后的「设置这台服务器」（不预填任何 Cloudflare 机密）：
 * 部署后 60 分钟内，第一个打开 /setup 的人可以点一次按钮，由服务器生成随机 SETUP_TOKEN 并返回连接链接；
 * 已配置 SETUP_TOKEN 机密时（命令行部署 / 超过窗口后手动补）只接受该机密。
 */
import { getAccount } from './auth.ts';
import { nowOf, type Env } from './types.ts';
import { json, randomToken, sha256Hex, timingSafeEqualStr } from './util.ts';

export const SETUP_WINDOW_MS = 60 * 60 * 1000;
const KEY_TOKEN_HASH = 'setup_token_hash';
const KEY_CLAIMED_AT = 'setup_claimed_at';

export type SetupMode = 'ready' | 'claim' | 'secret' | 'claimed' | 'expired';

export interface SetupStatus {
  needsSetup: boolean;
  canClaim: boolean;
  mode: SetupMode;
}

export function deployedAtOf(env: Env): number | null {
  if (typeof env.deployedAt === 'number' && Number.isFinite(env.deployedAt)) return env.deployedAt;
  const ts = env.CF_VERSION_METADATA?.timestamp;
  if (!ts) return null;
  const ms = Date.parse(ts);
  return Number.isFinite(ms) ? ms : null;
}

export async function claimedTokenHash(env: Env): Promise<string | null> {
  const row = await env.DB.prepare('SELECT v FROM setup_state WHERE k = ?').bind(KEY_TOKEN_HASH).first<{ v: string }>();
  return row?.v ?? null;
}

export async function getSetupStatus(env: Env, now = nowOf(env)): Promise<SetupStatus> {
  const account = await getAccount(env.DB);
  if (account) return { needsSetup: false, canClaim: false, mode: 'ready' };
  if (env.SETUP_TOKEN) return { needsSetup: true, canClaim: false, mode: 'secret' };
  if (await claimedTokenHash(env)) return { needsSetup: true, canClaim: false, mode: 'claimed' };
  const deployedAt = deployedAtOf(env);
  if (deployedAt !== null && now <= deployedAt + SETUP_WINDOW_MS) return { needsSetup: true, canClaim: true, mode: 'claim' };
  return { needsSetup: true, canClaim: false, mode: 'expired' };
}

export async function handleSetupStatus(env: Env): Promise<Response> {
  return json(await getSetupStatus(env));
}

export async function handleSetupClaim(env: Env, origin: string): Promise<Response> {
  const now = nowOf(env);
  const account = await getAccount(env.DB);
  if (account) return json({ error: 'already_setup', message: '这台服务器已经初始化过了。' }, 409);
  if (env.SETUP_TOKEN) {
    return json({ error: 'secret_required', message: '这台服务器配置了 SETUP_TOKEN，请直接输入它完成初始化。' }, 409);
  }
  const status = await getSetupStatus(env, now);
  if (status.mode === 'claimed') {
    return json({ error: 'already_claimed', message: '连接链接已经生成过了；如果丢失，可在 Cloudflare 控制台重置后重试。' }, 409);
  }
  if (status.mode !== 'claim') {
    return json(
      {
        error: 'window_expired',
        message: '部署已超过 60 分钟：请在 Cloudflare 控制台给 Worker 添加机密 SETUP_TOKEN，再回到本页输入它。',
      },
      409,
    );
  }
  const token = `note_setup_${randomToken(32)}`;
  const hash = await sha256Hex(token);
  const res = await env.DB.prepare('INSERT OR IGNORE INTO setup_state (k, v) VALUES (?, ?)').bind(KEY_TOKEN_HASH, hash).run();
  if (Number(res.meta.changes ?? 0) === 0) {
    return json({ error: 'already_claimed', message: '连接链接已经被其他人生成过一次了。' }, 409);
  }
  await env.DB.prepare('INSERT OR REPLACE INTO setup_state (k, v) VALUES (?, ?)').bind(KEY_CLAIMED_AT, String(now)).run();
  const link = `${origin.replace(/\/+$/, '')}/#setup=${encodeURIComponent(token)}`;
  return json({ ok: true, token, link });
}

export async function verifySetupToken(env: Env, input: string): Promise<boolean> {
  if (env.SETUP_TOKEN) return timingSafeEqualStr(input, env.SETUP_TOKEN);
  const stored = await claimedTokenHash(env);
  if (!stored) return false;
  return timingSafeEqualStr(await sha256Hex(input), stored);
}
