/** 共享 HTTP 小工具：凭据模式、鉴权头、设备信息与轻量 POST（Web 端 / 桌面端共用）。 */
import { PROTOCOL_VERSION, uuidv7 } from '@note/core';
import { readDesktopToken } from './desktopToken.ts';
import { hasLocalIpc, runtimePlatform, type RuntimePlatform } from '../app/tauri.ts';

/** Web 同源依赖 HttpOnly Cookie；桌面端跨源用 Authorization: Bearer（不携带 Cookie） */
export function credentialsFor(): RequestCredentials {
  return hasLocalIpc() ? 'omit' : 'include';
}

export function authHeaders(baseUrl: string, extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  if (hasLocalIpc()) {
    const token = readDesktopToken(baseUrl);
    if (token) headers.authorization = `Bearer ${token}`;
  }
  return headers;
}

export function hasDesktopToken(baseUrl: string): boolean {
  return !hasLocalIpc() || readDesktopToken(baseUrl) !== null;
}

export async function postJson<T>(baseUrl: string, path: string, body: unknown): Promise<{ status: number; body: T }> {
  const res = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    credentials: credentialsFor(),
    headers: authHeaders(baseUrl, { 'content-type': 'application/json', 'x-note-protocol': String(PROTOCOL_VERSION) }),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(SYNC_TIMEOUT_MS),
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

/** 纯函数：按运行平台与 UA 生成设备名（多端设备列表里可辨认） */
export function deviceNameOf(platform: RuntimePlatform, ua: string): string {
  if (platform === 'android') return 'Android 手机';
  if (platform !== 'web') {
    if (platform === 'macos' || /Macintosh|Mac OS X/.test(ua)) return 'Mac 桌面端';
    if (platform === 'windows' || /Windows/.test(ua)) return 'Windows 桌面端';
    return '桌面端';
  }
  if (/iPhone|iPad/.test(ua)) return 'iOS Safari';
  if (/Android/.test(ua)) return 'Android 浏览器';
  if (/Macintosh/.test(ua)) return 'Mac 浏览器';
  if (/Windows/.test(ua)) return 'Windows 浏览器';
  return 'Web 浏览器';
}

/** 纯函数：设备上报平台（Android 壳报 `android`，设备列表归手机组） */
export function devicePlatformOf(platform: RuntimePlatform): 'web' | 'desktop' | 'android' {
  if (platform === 'web') return 'web';
  return platform === 'android' ? 'android' : 'desktop';
}

export function deviceName(): string {
  try {
    return deviceNameOf(runtimePlatform(), navigator.userAgent);
  } catch {
    return 'Web 浏览器';
  }
}

export function devicePayload(): { id: string; name: string; platform: string } {
  return { id: deviceIdOf(), name: deviceName(), platform: devicePlatformOf(runtimePlatform()) };
}

export function deviceChannel(): 'web' | 'desktop' {
  return hasLocalIpc() ? 'desktop' : 'web';
}

export const QUICK_TIMEOUT_MS = 8_000; // 健康检测/设备/备份轻请求超时，避免无响应时一直转圈
export const SYNC_TIMEOUT_MS = 20_000; // 单轮同步往返超时：弱网上既给足时间，又不让 syncing 永远卡住
export const SNAPSHOT_TIMEOUT_MS = 30_000; // 全量快照单页（新设备 / 重置）
export const TRANSFER_TIMEOUT_MS = 60_000; // 附件上传下载与云端备份分片（大文件）
