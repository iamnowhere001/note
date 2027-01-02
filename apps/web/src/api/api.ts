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
import {
  QUICK_TIMEOUT_MS,
  SNAPSHOT_TIMEOUT_MS,
  SYNC_TIMEOUT_MS,
  TRANSFER_TIMEOUT_MS,
  authHeaders,
  credentialsFor,
  hasDesktopToken,
} from './http.ts';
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
    signal: AbortSignal.timeout(QUICK_TIMEOUT_MS),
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
    signal: AbortSignal.timeout(QUICK_TIMEOUT_MS),
  });
  return res.status === 200;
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
      signal: AbortSignal.timeout(TRANSFER_TIMEOUT_MS),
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
    signal: AbortSignal.timeout(TRANSFER_TIMEOUT_MS),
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
    signal: AbortSignal.timeout(QUICK_TIMEOUT_MS),
  });
  return res.status === 200;
}

/** 上传附件原图/缩略图到 R2（先传文件再推笔记；同 ID 同哈希 204 视为成功） */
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
    signal: AbortSignal.timeout(TRANSFER_TIMEOUT_MS),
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
    signal: AbortSignal.timeout(TRANSFER_TIMEOUT_MS),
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
      signal: AbortSignal.timeout(SYNC_TIMEOUT_MS),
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
      signal: AbortSignal.timeout(SYNC_TIMEOUT_MS),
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
    async sync(deviceId, mutations, after, limit, entities) {
      const res = await fetch(`${baseUrl}/api/v1/sync`, {
        method: 'POST',
        credentials: credentialsFor(),
        headers: authHeaders(baseUrl, { ...protocol, 'content-type': 'application/json' }),
        body: JSON.stringify({
          deviceId,
          after,
          limit,
          mutations,
          ...(entities && entities.length > 0 ? { entities: [...entities] } : {}),
        }),
        signal: AbortSignal.timeout(SYNC_TIMEOUT_MS),
      });
      if (res.status === 404) return legacySync(deviceId, mutations, after, limit);
      const body = (await res.json().catch(() => ({ error: 'bad_response', message: '服务端返回了无法解析的内容' }))) as
        | SyncResponse
        | { error: string; message: string };
      return { status: res.status, body };
    },
    async snapshot(after, limit, opts) {
      const q = new URLSearchParams({ limit: String(limit) });
      if (after !== null) q.set('after', after);
      if (opts?.entities && opts.entities.length > 0) q.set('entities', opts.entities.join(','));
      if (opts?.kbAfter) q.set('kbAfter', opts.kbAfter);
      if (opts?.docsAfter) q.set('docsAfter', opts.docsAfter);
      const res = await fetch(`${baseUrl}/api/v1/sync/snapshot?${q.toString()}`, {
        credentials: credentialsFor(),
        headers: authHeaders(baseUrl, protocol),
        signal: AbortSignal.timeout(SNAPSHOT_TIMEOUT_MS),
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
    sync: (deviceId, mutations, after, limit, entities) =>
      httpTransport(getBase()).sync(deviceId, mutations, after, limit, entities),
    snapshot: (after, limit, opts) => httpTransport(getBase()).snapshot(after, limit, opts),
  };
}
