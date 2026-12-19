/** Web 端与 Worker 的 HTTP 通道：同源或配置的 Worker 地址；会话用 HttpOnly Cookie，不存 token。 */
import { argon2id } from 'hash-wasm';
import { PROTOCOL_VERSION, uuidv7, type PullResponse, type PushResponse } from '@note/core';
import type { SyncTransport } from '@note/sync';

async function postJson<T>(url: string, body: unknown): Promise<{ status: number; body: T }> {
  const res = await fetch(url, {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json', 'x-note-protocol': String(PROTOCOL_VERSION) },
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
    if (/iPhone|iPad/.test(ua)) return 'iOS Safari';
    if (/Android/.test(ua)) return 'Android 浏览器';
    if (/Macintosh/.test(ua)) return 'Mac 浏览器';
    if (/Windows/.test(ua)) return 'Windows 浏览器';
  } catch {
    // ignore
  }
  return 'Web 浏览器';
}

export interface AuthParams {
  needsSetup: boolean;
  salt: string | null;
  kdf: { alg: string; m: number; t: number; p: number } | null;
  email: string | null;
}

const DEFAULT_KDF = { alg: 'argon2id', m: 65536, t: 3, p: 1 };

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
    credentials: 'include',
    headers: { 'x-note-protocol': String(PROTOCOL_VERSION) },
  });
  const body = (await res.json().catch(() => null)) as AuthParams | null;
  if (!body) return { status: res.status, needsSetup: false, salt: null, kdf: null, email: null };
  return { ...body, status: res.status };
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
  const res = await postJson<Record<string, unknown> | null>(`${baseUrl}/api/v1/auth/setup`, {
    setupToken: input.setupToken,
    email: input.email,
    salt,
    kdf: kdfJson,
    authKey,
    device: { id: deviceIdOf(), name: deviceName(), platform: 'web' },
    channel: 'web',
  });
  return finishAuth(res);
}

export async function loginAccount(baseUrl: string, email: string, password: string): Promise<AuthResult> {
  const params = await fetchAuthParams(baseUrl);
  if (params.needsSetup) return { ok: false, status: 200, needsSetup: true, message: '这个服务器尚未初始化，请先填写 SETUP_TOKEN 完成初始化。' };
  if (!params.salt || !params.kdf) return { ok: false, status: 500, message: '服务器返回的登录参数不完整。' };
  const authKey = await deriveAuthKey(password, params.salt, params.kdf);
  const res = await postJson<Record<string, unknown> | null>(`${baseUrl}/api/v1/auth/login`, {
    email: email.trim().toLowerCase(),
    authKey,
    device: { id: deviceIdOf(), name: deviceName(), platform: 'web' },
    channel: 'web',
  });
  return finishAuth(res);
}

export async function logoutAccount(baseUrl: string): Promise<void> {
  await fetch(`${baseUrl}/api/v1/auth/logout`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'x-note-protocol': String(PROTOCOL_VERSION) },
  }).catch(() => undefined);
}

export interface MeInfo {
  email: string;
  device: { id: string; name: string; platform: string };
  limits: { push: number; pull: number };
}

export async function fetchMe(baseUrl: string): Promise<MeInfo | null> {
  const res = await fetch(`${baseUrl}/api/v1/me`, {
    credentials: 'include',
    headers: { 'x-note-protocol': String(PROTOCOL_VERSION) },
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

export async function fetchDevices(baseUrl: string): Promise<DeviceInfo[]> {
  const res = await fetch(`${baseUrl}/api/v1/devices`, {
    credentials: 'include',
    headers: { 'x-note-protocol': String(PROTOCOL_VERSION) },
  });
  if (res.status !== 200) return [];
  const body = (await res.json().catch(() => null)) as { devices?: DeviceInfo[] } | null;
  return body?.devices ?? [];
}

export async function revokeDevice(baseUrl: string, deviceId: string): Promise<boolean> {
  const res = await fetch(`${baseUrl}/api/v1/devices/${encodeURIComponent(deviceId)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: { 'x-note-protocol': String(PROTOCOL_VERSION) },
  });
  return res.status === 200;
}

/** 同步引擎的 HTTP 传输实现（Web 渠道凭 Cookie 鉴权） */
export function httpTransport(baseUrl: string): SyncTransport {
  const headers = { 'x-note-protocol': String(PROTOCOL_VERSION) };
  return {
    async push(deviceId, mutations) {
      const res = await fetch(`${baseUrl}/api/v1/sync/push`, {
        method: 'POST',
        credentials: 'include',
        headers: { ...headers, 'content-type': 'application/json' },
        body: JSON.stringify({ deviceId, mutations }),
      });
      const body = (await res.json().catch(() => ({ error: 'bad_response', message: '服务端返回了无法解析的内容' }))) as
        | PushResponse
        | { error: string; message: string };
      return { status: res.status, body };
    },
    async pull(after, limit) {
      const res = await fetch(`${baseUrl}/api/v1/sync/pull?after=${after}&limit=${limit}`, {
        credentials: 'include',
        headers,
      });
      const body = (await res.json().catch(() => ({ error: 'bad_response', message: '服务端返回了无法解析的内容' }))) as
        | PullResponse
        | { error: string; message: string };
      return { status: res.status, body };
    },
    async maintenance() {
      const res = await fetch(`${baseUrl}/api/v1/maintenance/run`, {
        method: 'POST',
        credentials: 'include',
        headers,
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
