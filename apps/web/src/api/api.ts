/** Web 端与 Worker 的 HTTP 通道：同源或配置的 Worker 地址；Web 用 HttpOnly Cookie，桌面端用 Bearer token。 */
import {
  PROTOCOL_VERSION,
  type MutationInput,
  type PullResponse,
  type PushResponse,
  type SnapshotResponse,
  type SyncResponse,
} from '@note/core';
import type { SyncTransport } from '@note/sync';
import type { BackupManifest, BackupPart } from '../domain/transfer/backup.ts';
import { QUICK_TIMEOUT_MS, authHeaders, credentialsFor, devicePayload, deviceChannel, hasDesktopToken, postJson } from './http.ts';
import { rememberDesktopToken, type AuthResult } from './accountApi.ts';
export * from './http.ts';
export * from './accountApi.ts';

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
  if (res.status !== 200) throw new Error(`Token 列表读取失败（${res.status}）`);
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
  if (res.status !== 200) throw new Error(`Passkey 列表读取失败（${res.status}）`);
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
  const legacyPush = async (deviceId: string, mutations: MutationInput[]) => {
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
  };
  const legacyPull = async (after: number, limit: number) => {
    const res = await fetch(`${baseUrl}/api/v1/sync/pull?after=${after}&limit=${limit}`, {
      credentials: credentialsFor(),
      headers: authHeaders(baseUrl, protocol),
    });
    const body = (await res.json().catch(() => ({ error: 'bad_response', message: '服务端返回了无法解析的内容' }))) as
      | PullResponse
      | { error: string; message: string };
    return { status: res.status, body };
  };
  /** 未升级的自部署 Worker 没有 /api/v1/sync（404）：回退为旧 push + pull 两次请求并合并成同一响应 */
  type LegacySyncResult = { status: number; body: SyncResponse | { error: string; message: string } };
  const legacySync = async (deviceId: string, mutations: MutationInput[], after: number, limit: number): Promise<LegacySyncResult> => {
    let results: PushResponse['results'] = [];
    if (mutations.length > 0) {
      const pushed = await legacyPush(deviceId, mutations);
      if (pushed.status !== 200) return pushed as LegacySyncResult;
      results = (pushed.body as PushResponse).results;
    }
    const pulled = await legacyPull(after, limit);
    if (pulled.status !== 200) return pulled as LegacySyncResult;
    return { status: 200, body: { results, ...(pulled.body as PullResponse) } };
  };
  return {
    async sync(deviceId, mutations, after, limit) {
      const res = await fetch(`${baseUrl}/api/v1/sync`, {
        method: 'POST',
        credentials: credentialsFor(),
        headers: authHeaders(baseUrl, { ...protocol, 'content-type': 'application/json' }),
        body: JSON.stringify({ deviceId, after, limit, mutations }),
      });
      if (res.status === 404) return legacySync(deviceId, mutations, after, limit);
      const body = (await res.json().catch(() => ({ error: 'bad_response', message: '服务端返回了无法解析的内容' }))) as
        | SyncResponse
        | { error: string; message: string };
      return { status: res.status, body };
    },
    async snapshot(after, limit) {
      const q = new URLSearchParams({ limit: String(limit) });
      if (after !== null) q.set('after', after);
      const res = await fetch(`${baseUrl}/api/v1/sync/snapshot?${q.toString()}`, {
        credentials: credentialsFor(),
        headers: authHeaders(baseUrl, protocol),
      });
      const body = (await res.json().catch(() => ({ error: 'bad_response', message: '服务端返回了无法解析的内容' }))) as
        | SnapshotResponse
        | { error: string; message: string };
      return { status: res.status, body };
    },
  };
}

/** 同步引擎传输：baseUrl 每次现取（设置页可在运行时修改服务器地址） */
export function makeTransport(getBase: () => string): SyncTransport {
  return {
    sync: (deviceId, mutations, after, limit) => httpTransport(getBase()).sync(deviceId, mutations, after, limit),
    snapshot: (after, limit) => httpTransport(getBase()).snapshot(after, limit),
  };
}
