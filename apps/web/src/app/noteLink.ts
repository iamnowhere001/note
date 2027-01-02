/** 卡片分享链接（M200-01）：桌面 / Android 不再复制 note:// 深链，统一生成可分享的 Web 地址。 */
const HASH_PREFIX = '#/note/';

function httpBase(raw: string | null | undefined): string | null {
  const value = (raw ?? '').trim();
  if (!/^https?:\/\//i.test(value)) return null;
  try {
    const url = new URL(value);
    const path = url.pathname.replace(/\/+$/, '');
    return `${url.origin}${path}${path === '' ? '/' : ''}`;
  } catch {
    return null;
  }
}

export interface NoteLinkEnv {
  /** 同步服务地址（localStorage note.serverBase） */
  serverBase?: string | null;
  /** 浏览器同源地址（location.origin + location.pathname）；Tauri 壳传 null */
  webBase?: string | null;
}

/** 生成可分享链接：同步服务地址 → Web 同源地址 → 应用内 hash（不生成 note://） */
export function noteShareLink(id: string, env: NoteLinkEnv = {}): string {
  const base = httpBase(env.serverBase) ?? httpBase(env.webBase);
  const hash = `${HASH_PREFIX}${encodeURIComponent(id)}`;
  return base ? `${base}${hash}` : hash;
}
