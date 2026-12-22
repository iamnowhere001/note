/** 共享 HTTP 小工具：凭据模式、鉴权头、设备信息与轻量 POST（Web 端 / 桌面端共用）。 */
import { PROTOCOL_VERSION, uuidv7 } from '@note/core';
import { readDesktopToken } from './desktopToken.ts';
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

export function hasDesktopToken(baseUrl: string): boolean {
  return !isTauri() || readDesktopToken(baseUrl) !== null;
}

export async function postJson<T>(baseUrl: string, path: string, body: unknown): Promise<{ status: number; body: T }> {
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

export function devicePayload(): { id: string; name: string; platform: string } {
  return { id: deviceIdOf(), name: deviceName(), platform: isTauri() ? 'desktop' : 'web' };
}

export function deviceChannel(): 'web' | 'desktop' {
  return isTauri() ? 'desktop' : 'web';
}


export const QUICK_TIMEOUT_MS = 8_000; // 健康检测/设备/备份轻请求超时，避免无响应时一直转圈
