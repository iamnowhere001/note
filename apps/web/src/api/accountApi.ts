/** 账号、健康检查、配对链接与用量：设置页登录/初始化/改密/删号与服务器笔记使用的接口。 */
import { PROTOCOL_VERSION } from '@note/core';
import { clearDesktopToken, saveDesktopToken } from './desktopToken.ts';
import { hasLocalIpc } from '../app/tauri.ts';
import {
  QUICK_TIMEOUT_MS,
  SYNC_TIMEOUT_MS,
  authHeaders,
  credentialsFor,
  deviceChannel,
  devicePayload,
  hasDesktopToken,
  postJson,
} from './http.ts';

/** 密码最短长度（与服务端 setupSchema / changePasswordSchema 一致） */
export const MIN_PASSWORD_LENGTH = 12;

export interface AuthParams {
  needsSetup: boolean;
  email: string | null;
}

export async function fetchAuthParams(baseUrl: string): Promise<AuthParams & { status: number }> {
  const res = await fetch(`${baseUrl}/api/v1/auth/params`, {
    credentials: credentialsFor(),
    headers: { 'x-note-protocol': String(PROTOCOL_VERSION) },
    signal: AbortSignal.timeout(QUICK_TIMEOUT_MS),
  });
  const body = (await res.json().catch(() => null)) as AuthParams | null;
  if (!body) return { status: res.status, needsSetup: false, email: null };
  return { ...body, status: res.status };
}

export interface HealthInfo {
  name: string;
  protocol: number;
  minProtocol: number;
  needsSetup: boolean;
  version?: string;
  runtime?: string;
  region?: string;
}

export interface HealthResult {
  ok: boolean;
  compatible: boolean;
  status: number;
  info?: HealthInfo;
  message?: string;
}

/** 测试连接：免鉴权 `GET /api/v1/health`，同时校验协议版本是否与当前客户端一致 */
export async function fetchHealth(baseUrl: string): Promise<HealthResult> {
  if (!baseUrl) return { ok: false, compatible: false, status: 0, message: '还没有填写服务器地址' };
  try {
    const res = await fetch(`${baseUrl}/api/v1/health`, {
      credentials: credentialsFor(),
      headers: { 'x-note-protocol': String(PROTOCOL_VERSION) },
      signal: AbortSignal.timeout(QUICK_TIMEOUT_MS),
    });
    const info = (await res.json().catch(() => null)) as HealthInfo | null;
    if (!res.ok || !info || typeof info.protocol !== 'number') {
      return {
        ok: false,
        compatible: false,
        status: res.status,
        message: `服务器返回了无法识别的结果（${res.status}）`,
      };
    }
    const compatible = info.protocol === PROTOCOL_VERSION;
    return compatible
      ? { ok: true, compatible: true, status: res.status, info }
      : {
          ok: true,
          compatible: false,
          status: res.status,
          info,
          message: '服务器与本机客户端的同步协议版本不一致，请把两边都升级到最新版。',
        };
  } catch {
    return { ok: false, compatible: false, status: 0, message: '无法连接服务器，请检查地址与网络。' };
  }
}

export interface AuthResult {
  ok: boolean;
  status: number;
  message?: string;
  needsSetup?: boolean;
}

async function finishAuth(res: { status: number; body: Record<string, unknown> | null }): Promise<AuthResult> {
  if (res.status === 200) return { ok: true, status: 200 };
  const msg = typeof res.body?.message === 'string' ? res.body.message : `请求失败（${res.status}）`;
  return { ok: false, status: res.status, message: msg };
}

/** 初始化（M36-01 / ADR-0025）：服务端自己用 PBKDF2 哈希密码，客户端只发送邮箱 + 密码（+ 可选 SETUP_TOKEN） */
export async function setupAccount(
  baseUrl: string,
  input: { email: string; password: string; setupToken?: string },
): Promise<AuthResult> {
  const res = await postJson<Record<string, unknown> | null>(baseUrl, '/api/v1/auth/setup', {
    ...(input.setupToken?.trim() ? { setupToken: input.setupToken.trim() } : {}),
    email: input.email.trim().toLowerCase(),
    password: input.password,
    device: devicePayload(),
    channel: deviceChannel(),
  });
  return rememberDesktopToken(baseUrl, res);
}

export async function loginAccount(baseUrl: string, email: string, password: string): Promise<AuthResult> {
  const params = await fetchAuthParams(baseUrl);
  if (params.needsSetup) {
    return { ok: false, status: 200, needsSetup: true, message: '这个服务器还没有初始化，请先创建第一个账号。' };
  }
  const res = await postJson<Record<string, unknown> | null>(baseUrl, '/api/v1/auth/login', {
    email: email.trim().toLowerCase(),
    password,
    device: devicePayload(),
    channel: deviceChannel(),
  });
  return rememberDesktopToken(baseUrl, res);
}

/** 桌面端登录/初始化成功后，响应体会带 token（Web 渠道走 HttpOnly Cookie，不返回 token） */
export async function rememberDesktopToken(
  baseUrl: string,
  res: { status: number; body: Record<string, unknown> | null },
): Promise<AuthResult> {
  const result = await finishAuth(res);
  if (result.ok && hasLocalIpc()) {
    const token = typeof res.body?.token === 'string' ? res.body.token : '';
    if (token) saveDesktopToken(baseUrl, token);
  }
  return result;
}

export async function logoutAccount(baseUrl: string): Promise<void> {
  try {
    await fetch(`${baseUrl}/api/v1/auth/logout`, {
      method: 'POST',
      credentials: credentialsFor(),
      headers: authHeaders(baseUrl, { 'x-note-protocol': String(PROTOCOL_VERSION) }),
      signal: AbortSignal.timeout(QUICK_TIMEOUT_MS),
    });
  } catch {
    // 离线也照常清掉本机会话
  }
  clearDesktopToken(baseUrl);
}

/** 修改密码：服务端重新哈希并撤销其他会话 */
export async function changePassword(baseUrl: string, newPassword: string): Promise<AuthResult> {
  const res = await fetch(`${baseUrl}/api/v1/account/password`, {
    method: 'POST',
    credentials: credentialsFor(),
    headers: authHeaders(baseUrl, { 'content-type': 'application/json', 'x-note-protocol': String(PROTOCOL_VERSION) }),
    body: JSON.stringify({ newPassword }),
    signal: AbortSignal.timeout(SYNC_TIMEOUT_MS),
  });
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  return finishAuth({ status: res.status, body });
}

/** 删除账号与全部云端数据：用当前密码确认 */
export async function deleteAccount(baseUrl: string, password: string): Promise<AuthResult> {
  const res = await fetch(`${baseUrl}/api/v1/account`, {
    method: 'DELETE',
    credentials: credentialsFor(),
    headers: authHeaders(baseUrl, { 'content-type': 'application/json', 'x-note-protocol': String(PROTOCOL_VERSION) }),
    body: JSON.stringify({ confirm: 'DELETE', password }),
    signal: AbortSignal.timeout(SYNC_TIMEOUT_MS),
  });
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  const result = await finishAuth({ status: res.status, body });
  if (result.ok) clearDesktopToken(baseUrl);
  return result;
}

export interface UsageInfo {
  notes: number;
  deletedNotes: number;
  attachments: number;
  attachmentBytes: number;
  approxDbBytes: number;
  limitBytes: number;
  freeTierNote: string;
}

/** 服务器空间用量（设置页「空间」行；失败返回 null，不影响其它状态展示） */
export async function fetchUsage(baseUrl: string): Promise<UsageInfo | null> {
  if (!hasDesktopToken(baseUrl)) return null;
  try {
    const res = await fetch(`${baseUrl}/api/v1/usage`, {
      credentials: credentialsFor(),
      headers: authHeaders(baseUrl, { 'x-note-protocol': String(PROTOCOL_VERSION) }),
      signal: AbortSignal.timeout(QUICK_TIMEOUT_MS),
    });
    if (res.status !== 200) return null;
    return (await res.json().catch(() => null)) as UsageInfo | null;
  } catch {
    return null;
  }
}

export interface PairStartResult {
  ok: boolean;
  token?: string;
  link?: string;
  expiresAt?: number;
  message?: string;
  retryAfter?: number;
}

/** 生成一次性配对链接（M35-01）：明文只在这次响应里出现，默认 10 分钟、只用一次 */
export async function startPairLink(baseUrl: string): Promise<PairStartResult> {
  const res = await postJson<Record<string, unknown> | null>(baseUrl, '/api/v1/pair/start', {});
  if (res.status === 200 && typeof res.body?.link === 'string' && typeof res.body?.token === 'string') {
    return {
      ok: true,
      token: res.body.token,
      link: res.body.link,
      expiresAt: typeof res.body.expiresAt === 'number' ? res.body.expiresAt : Date.now() + 10 * 60 * 1000,
    };
  }
  return {
    ok: false,
    message: typeof res.body?.message === 'string' ? res.body.message : `生成配对链接失败（${res.status}）`,
    ...(typeof res.body?.retryAfter === 'number' ? { retryAfter: res.body.retryAfter } : {}),
  };
}

/** 在另一台设备上认领配对链接：换取该设备的会话（桌面端存 Bearer token，Web 走 Cookie） */
export async function claimPairLink(baseUrl: string, token: string): Promise<AuthResult> {
  const res = await postJson<Record<string, unknown> | null>(baseUrl, '/api/v1/pair/claim', {
    token,
    device: devicePayload(),
    channel: deviceChannel(),
  });
  return rememberDesktopToken(baseUrl, res);
}
