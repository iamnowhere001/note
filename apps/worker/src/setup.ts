/**
 * 首次初始化状态（M36-01 / ADR-0024）：
 * - 配置了 SETUP_TOKEN：必须带对该机密才能初始化（mode='secret'）；
 * - 未配置：首个访问者可直接在 /setup 单页创建账号（mode='open'，INSERT 主键防并发重复初始化）；
 * - 不再有「部署后 60 分钟认领窗口」与认领中间态。
 */
import { accountNeedsSetup, getAccount } from './auth.ts';
import type { Env } from './types.ts';
import { timingSafeEqualStr } from './util.ts';

export type SetupMode = 'ready' | 'open' | 'secret';

export interface SetupStatus {
  needsSetup: boolean;
  mode: SetupMode;
}

export async function getSetupStatus(env: Env): Promise<SetupStatus> {
  const account = await getAccount(env.DB);
  if (!accountNeedsSetup(account)) return { needsSetup: false, mode: 'ready' };
  return { needsSetup: true, mode: env.SETUP_TOKEN ? 'secret' : 'open' };
}

export function verifySetupToken(env: Env, input: unknown): boolean {
  if (!env.SETUP_TOKEN) return true;
  return typeof input === 'string' && input.length > 0 && timingSafeEqualStr(input, env.SETUP_TOKEN);
}
