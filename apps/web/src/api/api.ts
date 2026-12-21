/** Web 端与 Worker 的 HTTP 通道：同源或配置的 Worker 地址；Web 用 HttpOnly Cookie，桌面端用 Bearer token。 */
import { PROTOCOL_VERSION, uuidv7, type PullResponse, type PushResponse } from '@note/core';
import type { SyncTransport } from '@note/sync';
import { DEFAULT_KDF, validateAuthParams } from './authParams.ts';
import type { BackupManifest, BackupPart } from '../domain/transfer/backup.ts';
import { clearDesktopToken, readDesktopToken, saveDesktopToken } from './desktopToken.ts';
import { isTauri } from '../app/tauri.ts';

/** Web 同源依赖 HttpOnly Cookie；桌面端跨源用 Authorization: Bearer（不携带 Cookie） */
export function credentialsFor(): RequestCredentials {
  return isTauri() ? 'omit' : 'include';
}

export function authHeaders(baseUrl: string, extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  if (isTauri()) {
    const token = readDesktopToken(baseUrl);
    if (token) headers.authorization = `Bearer ${token}`;
  }
  return headers;
}

function hasDesktopToken(baseUrl: string): boolean {
  return !isTauri() || readDesktopToken(baseUrl) !== null;
}

async function postJson<T>(baseUrl: string, path: string, body: unknown): Promise<{ status: number; body: T }> {
  const res = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    credentials: credentialsFor(),
    headers: authHeaders(baseUrl, { 'content-type': 'application/json', 'x-note-protocol': String(PROTOCOL_VERSION) }),
    body: JSON.stringify(body),
  });
  const parsed = (await res.json().catch(() => null)) as T;
  return { status: res.status, body: parsed };
}

export function deviceIdOf(): string {
  const KEY = 'note.deviceId';
  try {
    const existing = localStorage.getItem(KEY);
    if (existing) return existing;
  } catch {
    // ignore
  }
  const id = uuidv7();
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // ignore
  }
  return id;
}

export function deviceName(): string {
  try {
    const ua = navigator.userAgent;
    if (isTauri()) {
      if (/Macintosh|Mac OS X/.test(ua)) return 'Mac 桌面端';
      if (/Windows/.test(ua)) return 'Windows 桌面端';
      return '桌面端';
    }
    if (/iPhone|iPad/.test(ua)) return 'iOS Safari';
    if (/Android/.test(ua)) return 'Android 浏览器';
    if (/Macintosh/.test(ua)) return 'Mac 浏览器';
    if (/Windows/.test(ua)) return 'Windows 浏览器';
  } catch {
    // ignore
  }
  return 'Web 浏览器';
}

function devicePayload(): { id: string; name: string; platform: string } {
  return { id: deviceIdOf(), name: deviceName(), platform: isTauri() ? 'desktop' : 'web' };
}

function deviceChannel(): 'web' | 'desktop' {
  return isTauri() ? 'desktop' : 'web';
}

export interface AuthParams {
  needsSetup: boolean;
  salt: string | null;
  kdf: { alg: string; m: number; t: number; p: number } | null;
  email: string | null;
}

function randomSaltBase64(bytes = 16): string {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  let bin = '';
  for (const b of buf) bin += String.fromCharCode(b);
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

/** 客户端派生 authKey = Argon2id(密码, salt, kdf)；服务端只见其 SHA-256 */
export async function deriveAuthKey(password: string, saltB64: string, kdf: { m: number; t: number; p: number }): Promise<string> {
  // 登录 KDF 体积较大且只在登录 / 改密时需要：按需加载，不占首屏解析
  const { argon2id } = await import('hash-wasm');
  return argon2id({
    password,
    salt: base64ToBytes(saltB64),
    parallelism: kdf.p,
    iterations: kdf.t,
    memorySize: kdf.m,
    hashLength: 32,
    outputType: 'hex',
  });
}

export async function fetchAuthParams(baseUrl: string): Promise<AuthParams & { status: number }> {
  const res = await fetch(`${baseUrl}/api/v1/auth/params`, {
    credentials: credentialsFor(),
    headers: { 'x-note-protocol': String(PROTOCOL_VERSION) },
  });
  const body = (await res.json().catch(() => null)) as AuthParams | null;
  if (!body) return { status: res.status, needsSetup: false, salt: null, kdf: null, email: null };
  return { ...body, status: res.status };
}

export interface HealthInfo {
  name: string;
  protocol: number;
  minProtocol: number;
  needsSetup: boolean;
  version?: string;
}

export interface HealthResult {
  ok: boolean;
  compatible: boolean;
  status: number;
  info?: HealthInfo;
  message?: string;
}

const QUICK_TIMEOUT_MS = 8_000; // 健康检测/设备/备份轻请求超时，避免无响应时一直转圈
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
      return { ok: false, compatible: false, status: res.status, message: `服务器返回了无法识别的结果（${res.status}）` };
    }
    const compatible = info.protocol === PROTOCOL_VERSION;
    return compatible
      ? { ok: true, compatible: true, status: res.status, info }
      : { ok: true, compatible: false, status: res.status, info, message: '服务器与本机客户端的同步协议版本不一致，请把两边都升级到最新版。' };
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

export async function setupAccount(
  baseUrl: string,
  input: { setupToken: string; email: string; password: string },
): Promise<AuthResult> {
  const salt = randomSaltBase64(16);
  const kdfJson = JSON.stringify(DEFAULT_KDF);
  const authKey = await deriveAuthKey(input.password, salt, DEFAULT_KDF);
  const res = await postJson<Record<string, unknown> | null>(baseUrl, '/api/v1/auth/setup', {
    setupToken: input.setupToken,
    email: input.email,
    salt,
    kdf: kdfJson,
    authKey,
    device: devicePayload(),
    channel: deviceChannel(),
  });
  return rememberDesktopToken(baseUrl, res);
}

export async function loginAccount(baseUrl: string, email: string, password: string): Promise<AuthResult> {
  const params = await fetchAuthParams(baseUrl);
  if (params.needsSetup) return { ok: false, status: 200, needsSetup: true, message: '这个服务器尚未初始化，请先填写 SETUP_TOKEN 完成初始化。' };
  if (!params.salt || !params.kdf) return { ok: false, status: 500, message: '服务器返回的登录参数不完整。' };
  const checked = validateAuthParams({ salt: params.salt, kdf: params.kdf });
  if (!checked) return { ok: false, status: 400, message: '服务器返回的加密参数不受支持，已拒绝登录。' };
  const authKey = await deriveAuthKey(password, checked.salt, checked.kdf);
  const res = await postJson<Record<string, unknown> | null>(baseUrl, '/api/v1/auth/login', {
    email: email.trim().toLowerCase(),
    authKey,
    device: devicePayload(),
    channel: deviceChannel(),
  });
  return rememberDesktopToken(baseUrl, res);
}

/** 桌面端登录/初始化成功后，响应体会带 token（Web 渠道走 HttpOnly Cookie，不返回 token） */
async function rememberDesktopToken(
  baseUrl: string,
  res: { status: number; body: Record<string, unknown> | null },
): Promise<AuthResult> {
  const result = await finishAuth(res);
  if (result.ok && isTauri()) {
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
    });
  } catch {
    // 离线也照常清掉本机会话
  }
  clearDesktopToken(baseUrl);
}

/** 修改密码：新随机盐 + 新 authKey；服务端只存 SHA-256(authKey)，并撤销其他会话 */
export async function changePassword(baseUrl: string, newPassword: string): Promise<AuthResult> {
  const salt = randomSaltBase64(16);
  const kdfJson = JSON.stringify(DEFAULT_KDF);
  const newAuthKey = await deriveAuthKey(newPassword, salt, DEFAULT_KDF);
  const res = await fetch(`${baseUrl}/api/v1/account/password`, {
    method: 'POST',
    credentials: credentialsFor(),
    headers: authHeaders(baseUrl, { 'content-type': 'application/json', 'x-note-protocol': String(PROTOCOL_VERSION) }),
    body: JSON.stringify({ newSalt: salt, newKdf: kdfJson, newAuthKey }),
  });
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  return finishAuth({ status: res.status, body });
}

/** 删除账号与全部云端数据：用当前密码派生 authKey 做二次确认 */
export async function deleteAccount(baseUrl: string, password: string): Promise<AuthResult> {
  const params = await fetchAuthParams(baseUrl);
  if (params.needsSetup || !params.salt || !params.kdf) return { ok: false, status: 400, message: '当前服务器尚未初始化。' };
  const checked = validateAuthParams({ salt: params.salt, kdf: params.kdf });
  if (!checked) return { ok: false, status: 400, message: '服务器返回的加密参数不受支持，已拒绝操作。' };
  const authKey = await deriveAuthKey(password, checked.salt, checked.kdf);
  const res = await fetch(`${baseUrl}/api/v1/account`, {
    method: 'DELETE',
    credentials: credentialsFor(),
    headers: authHeaders(baseUrl, { 'content-type': 'application/json', 'x-note-protocol': String(PROTOCOL_VERSION) }),
    body: JSON.stringify({ confirm: 'DELETE', authKey }),
  });
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  const result = await finishAuth({ status: res.status, body });
  if (result.ok) clearDesktopToken(baseUrl);
  return result;
}

export interface MeInfo {
  email: string;
  device: { id: string; name: string; platform: string };
  limits: { push: number; pull: number };
}

export async function fetchMe(baseUrl: string): Promise<MeInfo | null> {
  if (!hasDesktopToken(baseUrl)) return null;
  const res = await fetch(`${baseUrl}/api/v1/me`, {
    credentials: credentialsFor(),
    headers: authHeaders(baseUrl, { 'x-note-protocol': String(PROTOCOL_VERSION) }),
  });
  if (res.status !== 200) return null;
  return (await res.json().catch(() => null)) as MeInfo | null;
}

export interface DeviceInfo {
  id: string;
  name: string;
  platform: string;
  last_seen_at: number | null;
  last_cursor: number;
  created_at: number;
  revoked_at: number | null;
}

/** 读取已登录设备列表；网络或服务端异常时抛出，由设置页展示重试（不静默吞成空列表） */
export async function fetchDevices(baseUrl: string): Promise<DeviceInfo[]> {
  const res = await fetch(`${baseUrl}/api/v1/devices`, {
    credentials: credentialsFor(),
    headers: authHeaders(baseUrl, { 'x-note-protocol': String(PROTOCOL_VERSION) }),
    signal: AbortSignal.timeout(QUICK_TIMEOUT_MS),
  });
  const body = (await res.json().catch(() => null)) as { devices?: DeviceInfo[] } | null;
  if (res.status !== 200 || !body || !Array.isArray(body.devices)) throw new Error(`设备列表读取失败（${res.status}）`);
  return body.devices;
}

export async function revokeDevice(baseUrl: string, deviceId: string): Promise<boolean> {
  const res = await fetch(`${baseUrl}/api/v1/devices/${encodeURIComponent(deviceId)}`, {
    method: 'DELETE',
    credentials: credentialsFor(),
    headers: authHeaders(baseUrl, { 'x-note-protocol': String(PROTOCOL_VERSION) }),
  });
  return res.status === 200;
}

export interface ApiTokenInfo {
  id: string;
  name: string;
  createdAt: number;
  lastUsedAt: number | null;
  revokedAt: number | null;
}

/** 个人 API Token（M7-03）：管理接口只接受会话鉴权；明文 Token 仅在创建响应里返回一次 */
export async function fetchApiTokens(baseUrl: string): Promise<ApiTokenInfo[]> {
  const res = await fetch(`${baseUrl}/api/v1/tokens`, {
    credentials: credentialsFor(),
    headers: authHeaders(baseUrl, { 'x-note-protocol': String(PROTOCOL_VERSION) }),
  });
  if (res.status !== 200) return [];
  const body = (await res.json().catch(() => null)) as { tokens?: ApiTokenInfo[] } | null;
  return body?.tokens ?? [];
}

export async function createApiToken(
  baseUrl: string,
  name: string,
): Promise<{ ok: boolean; token?: string; info?: ApiTokenInfo; message?: string }> {
  const res = await postJson<Record<string, unknown> | null>(baseUrl, '/api/v1/tokens', { name });
  const message = typeof res.body?.message === 'string' ? res.body.message : undefined;
  if (res.status === 201 && typeof res.body?.token === 'string') {
    const info = res.body.info as ApiTokenInfo | undefined;
    return { ok: true, token: res.body.token, ...(info ? { info } : {}) };
  }
  return { ok: false, ...(message ? { message } : {}) };
}

export async function revokeApiToken(baseUrl: string, id: string): Promise<boolean> {
  const res = await fetch(`${baseUrl}/api/v1/tokens/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: credentialsFor(),
    headers: authHeaders(baseUrl, { 'x-note-protocol': String(PROTOCOL_VERSION) }),
  });
  return res.status === 200;
}

export interface PasskeyCredentialDescriptor {
  id: string;
  type: 'public-key';
  transports?: string[];
}

export interface PasskeyRegisterOptions {
  challenge: string;
  rpId: string;
  rpName: string;
  timeout: number;
  user: { id: string; name: string; displayName: string };
  excludeCredentials: PasskeyCredentialDescriptor[];
}

export interface PasskeyLoginOptions {
  challenge: string;
  rpId: string;
  timeout: number;
  userVerification: string;
  allowCredentials: PasskeyCredentialDescriptor[];
}

export interface PasskeyInfo {
  id: string;
  name: string;
  createdAt: number;
  lastUsedAt: number | null;
  transports?: string[];
}

export async function fetchPasskeys(baseUrl: string): Promise<PasskeyInfo[]> {
  const res = await fetch(`${baseUrl}/api/v1/auth/passkeys`, {
    credentials: credentialsFor(),
    headers: authHeaders(baseUrl, { 'x-note-protocol': String(PROTOCOL_VERSION) }),
  });
  if (res.status !== 200) return [];
  const body = (await res.json().catch(() => null)) as { passkeys?: PasskeyInfo[] } | null;
  return body?.passkeys ?? [];
}

export async function deletePasskey(baseUrl: string, id: string): Promise<boolean> {
  const res = await fetch(`${baseUrl}/api/v1/auth/passkeys/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: credentialsFor(),
    headers: authHeaders(baseUrl, { 'x-note-protocol': String(PROTOCOL_VERSION) }),
  });
  return res.status === 200;
}

export async function passkeyRegisterOptions(baseUrl: string): Promise<PasskeyRegisterOptions | { error: string; message: string }> {
  const res = await postJson<Record<string, unknown> | null>(baseUrl, '/api/v1/auth/passkey/register/options', {});
  if (res.status === 200 && res.body && typeof res.body.challenge === 'string') return res.body as unknown as PasskeyRegisterOptions;
  return { error: 'failed', message: typeof res.body?.message === 'string' ? res.body.message : '无法开始添加 Passkey' };
}

export async function passkeyRegisterVerify(
  baseUrl: string,
  payload: { id: string; clientDataJSON: string; attestationObject: string; name: string; transports: string[] },
): Promise<{ ok: boolean; message?: string }> {
  const res = await postJson<Record<string, unknown> | null>(baseUrl, '/api/v1/auth/passkey/register/verify', payload);
  if (res.status === 201) return { ok: true };
  return { ok: false, message: typeof res.body?.message === 'string' ? res.body.message : '添加 Passkey 失败' };
}

export async function passkeyLoginOptions(baseUrl: string): Promise<{ ok: true; options: PasskeyLoginOptions } | { ok: false; message: string }> {
  try {
    const res = await postJson<Record<string, unknown> | null>(baseUrl, '/api/v1/auth/passkey/login/options', {});
    if (res.status === 200 && res.body && typeof res.body.challenge === 'string') {
      return { ok: true, options: res.body as unknown as PasskeyLoginOptions };
    }
    return { ok: false, message: typeof res.body?.message === 'string' ? res.body.message : '无法使用 Passkey 登录' };
  } catch {
    return { ok: false, message: '连接不上服务器，请检查网络后重试。' };
  }
}

export async function passkeyLoginVerify(
  baseUrl: string,
  payload: { id: string; clientDataJSON: string; authenticatorData: string; signature: string; userHandle?: string },
): Promise<AuthResult & { email?: string }> {
  const res = await postJson<Record<string, unknown> | null>(baseUrl, '/api/v1/auth/passkey/login/verify', {
    ...payload,
    device: devicePayload(),
    channel: deviceChannel(),
  });
  const base = await rememberDesktopToken(baseUrl, res);
  if (base.ok && typeof res.body?.email === 'string') return { ...base, email: res.body.email };
  return base;
}

export interface BackupInfo {
  date: string;
  parts: number;
  hasManifest: boolean;
}

/** 上传每周逻辑备份：逐片 PUT（≤4MB，带 sha256），全部成功后 POST complete 写 manifest */
export async function uploadBackup(
  baseUrl: string,
  date: string,
  parts: BackupPart[],
  manifest: BackupManifest,
): Promise<{ ok: boolean; message?: string }> {
  const protocol = { 'x-note-protocol': String(PROTOCOL_VERSION) };
  for (const p of parts) {
    const res = await fetch(`${baseUrl}/api/v1/backups/${date}/parts/${p.n}`, {
      method: 'PUT',
      credentials: credentialsFor(),
      headers: authHeaders(baseUrl, { ...protocol, 'content-type': 'application/gzip', 'x-content-sha256': p.sha256 }),
      body: p.data.buffer.slice(p.data.byteOffset, p.data.byteOffset + p.data.byteLength) as ArrayBuffer,
    });
    if (res.status !== 200 && res.status !== 204) {
      const body = (await res.json().catch(() => null)) as { message?: string } | null;
      return { ok: false, message: body?.message ?? `分片 ${p.n} 上传失败` };
    }
  }
  const done = await fetch(`${baseUrl}/api/v1/backups/${date}/complete`, {
    method: 'POST',
    credentials: credentialsFor(),
    headers: authHeaders(baseUrl, { ...protocol, 'content-type': 'application/json' }),
    body: JSON.stringify(manifest),
  });
  if (done.status !== 200) {
    const body = (await done.json().catch(() => null)) as { message?: string } | null;
    return { ok: false, message: body?.message ?? '备份 manifest 提交失败' };
  }
  return { ok: true };
}

export async function fetchBackups(baseUrl: string): Promise<BackupInfo[]> {
  const res = await fetch(`${baseUrl}/api/v1/backups`, {
    credentials: credentialsFor(),
    headers: authHeaders(baseUrl, { 'x-note-protocol': String(PROTOCOL_VERSION) }),
    signal: AbortSignal.timeout(QUICK_TIMEOUT_MS),
  });
  if (res.status !== 200) return [];
  const body = (await res.json().catch(() => null)) as { backups?: BackupInfo[] } | null;
  return body?.backups ?? [];
}

export async function deleteBackup(baseUrl: string, date: string): Promise<boolean> {
  const res = await fetch(`${baseUrl}/api/v1/backups/${encodeURIComponent(date)}`, {
    method: 'DELETE',
    credentials: credentialsFor(),
    headers: authHeaders(baseUrl, { 'x-note-protocol': String(PROTOCOL_VERSION) }),
  });
  return res.status === 200;
}

/** 上传附件原图/缩略图到 R2（先传文件再推卡片；同 ID 同哈希 204 视为成功） */
export async function uploadFile(
  baseUrl: string,
  id: string,
  kind: 'orig' | 'thumb',
  bytes: Uint8Array,
  mime: string,
  sha256: string,
): Promise<{ ok: boolean; message?: string }> {
  const res = await fetch(`${baseUrl}/api/v1/files/${id}?kind=${kind}`, {
    method: 'PUT',
    credentials: credentialsFor(),
    headers: authHeaders(baseUrl, {
      'content-type': mime,
      'x-content-sha256': sha256,
      'x-note-protocol': String(PROTOCOL_VERSION),
    }),
    body: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
  });
  if (res.status === 200 || res.status === 204) return { ok: true };
  const body = (await res.json().catch(() => null)) as { message?: string } | null;
  return { ok: false, message: body?.message ?? '附件上传失败' };
}

export async function downloadFile(
  baseUrl: string,
  id: string,
  kind: 'orig' | 'thumb',
): Promise<{ bytes: Uint8Array; sha256: string; mime: string }> {
  const res = await fetch(`${baseUrl}/api/v1/files/${id}?kind=${kind}`, {
    credentials: credentialsFor(),
    headers: authHeaders(baseUrl, { 'x-note-protocol': String(PROTOCOL_VERSION) }),
  });
  if (res.status !== 200) throw new Error(`附件下载失败（${res.status}）`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  return {
    bytes,
    sha256: (res.headers.get('x-content-sha256') ?? '').toLowerCase(),
    mime: (res.headers.get('content-type') ?? 'application/octet-stream').split(';')[0] ?? 'application/octet-stream',
  };
}

/** 同步引擎的 HTTP 传输实现（Web 渠道凭 Cookie 鉴权，桌面端凭 Bearer token） */
export function httpTransport(baseUrl: string): SyncTransport {
  const protocol = { 'x-note-protocol': String(PROTOCOL_VERSION) };
  return {
    async push(deviceId, mutations) {
      const res = await fetch(`${baseUrl}/api/v1/sync/push`, {
        method: 'POST',
        credentials: credentialsFor(),
        headers: authHeaders(baseUrl, { ...protocol, 'content-type': 'application/json' }),
        body: JSON.stringify({ deviceId, mutations }),
      });
      const body = (await res.json().catch(() => ({ error: 'bad_response', message: '服务端返回了无法解析的内容' }))) as
        | PushResponse
        | { error: string; message: string };
      return { status: res.status, body };
    },
    async pull(after, limit) {
      const res = await fetch(`${baseUrl}/api/v1/sync/pull?after=${after}&limit=${limit}`, {
        credentials: credentialsFor(),
        headers: authHeaders(baseUrl, protocol),
      });
      const body = (await res.json().catch(() => ({ error: 'bad_response', message: '服务端返回了无法解析的内容' }))) as
        | PullResponse
        | { error: string; message: string };
      return { status: res.status, body };
    },
    async maintenance() {
      const res = await fetch(`${baseUrl}/api/v1/maintenance/run`, {
        method: 'POST',
        credentials: credentialsFor(),
        headers: authHeaders(baseUrl, protocol),
      });
      return { status: res.status, body: await res.json().catch(() => null) };
    },
  };
}

/** 同步引擎传输：baseUrl 每次现取（设置页可在运行时修改服务器地址） */
export function makeTransport(getBase: () => string): SyncTransport {
  return {
    push: (deviceId, mutations) => httpTransport(getBase()).push(deviceId, mutations),
    pull: (after, limit) => httpTransport(getBase()).pull(after, limit),
    maintenance: () => httpTransport(getBase()).maintenance!(),
  };
}
