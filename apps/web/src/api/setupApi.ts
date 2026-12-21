/** 一键部署后的自设置 API：查询能否认领，以及认领生成一次性连接链接 */
import { PROTOCOL_VERSION } from '@note/core';
import { authHeaders, credentialsFor } from './api.ts';

export type SetupMode = 'ready' | 'claim' | 'secret' | 'claimed' | 'expired';

export interface SetupStatus {
  needsSetup: boolean;
  canClaim: boolean;
  mode: SetupMode;
}

/** 部署后 60 分钟内是否可一键生成初始化令牌（/api/v1/setup/status） */
export async function fetchSetupStatus(baseUrl: string): Promise<SetupStatus> {
  const res = await fetch(`${baseUrl}/api/v1/setup/status`, {
    credentials: credentialsFor(),
    headers: { 'x-note-protocol': String(PROTOCOL_VERSION) },
  });
  const body = (await res.json().catch(() => null)) as SetupStatus | null;
  if (!res.ok || !body) throw new Error(`setup status ${res.status}`);
  return body;
}

/** 点一次「设置这台服务器」：服务器生成随机 SETUP_TOKEN，返回只显示一次的连接链接 */
export async function claimSetup(
  baseUrl: string,
): Promise<{ ok: true; token: string; link: string } | { ok: false; message: string }> {
  const res = await fetch(`${baseUrl}/api/v1/setup/claim`, {
    method: 'POST',
    credentials: credentialsFor(),
    headers: authHeaders(baseUrl, { 'content-type': 'application/json', 'x-note-protocol': String(PROTOCOL_VERSION) }),
  });
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (res.ok && typeof body?.token === 'string' && typeof body?.link === 'string') {
    return { ok: true, token: body.token, link: body.link };
  }
  return { ok: false, message: typeof body?.message === 'string' ? body.message : `设置失败（${res.status}）` };
}
