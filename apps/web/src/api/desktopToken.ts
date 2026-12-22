/**
 * 桌面端（Tauri webview）会话凭据与服务器配置。
 * 桌面端 WebView 与 Worker 不同源，走 Bearer token 而不是 HttpOnly Cookie；token 按规范化 origin 存于本机 webview 存储。
 * （v3.0 §5.5 原计划存 Keychain；不新增 Rust 依赖的约束下先用本机存储，已在 M5-02 任务卡记录偏差。）
 */

export function normalizeOrigin(input: string): string {
  let trimmed = input.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  // 用户常直接粘贴不带协议的地址（如 note.example.workers.dev）：补全协议再解析；本机地址默认 http
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) && !/\s/.test(trimmed)) {
    const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i.test(trimmed);
    trimmed = `${local ? 'http' : 'https'}://${trimmed}`;
  }
  try {
    const url = new URL(trimmed);
    return `${url.protocol}//${url.host}`;
  } catch {
    return trimmed;
  }
}

const TOKEN_PREFIX = 'note.desktopToken.';
export const SERVER_BASE_KEY = 'note.serverBase';

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function readDesktopToken(baseUrl: string): string | null {
  const origin = normalizeOrigin(baseUrl);
  if (!origin) return null;
  return storage()?.getItem(TOKEN_PREFIX + origin) ?? null;
}

export function saveDesktopToken(baseUrl: string, token: string): void {
  const origin = normalizeOrigin(baseUrl);
  if (!origin || !token) return;
  try {
    storage()?.setItem(TOKEN_PREFIX + origin, token);
  } catch {
    // 存不下时只保留内存 token 会在重开后丢失；忽略（下次登录会重试）
  }
}

export function clearDesktopToken(baseUrl: string): void {
  const origin = normalizeOrigin(baseUrl);
  if (!origin) return;
  try {
    storage()?.removeItem(TOKEN_PREFIX + origin);
  } catch {
    // ignore
  }
}

export function readSavedServer(): string {
  return storage()?.getItem(SERVER_BASE_KEY) ?? '';
}