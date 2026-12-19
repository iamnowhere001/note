/** Hash 路由与本地偏好读取（纯函数，无 React 依赖） */
import type { NavKey } from './components/Sidebar.tsx';

export interface Route {
  view: NavKey;
  tagKey: string | null;
  focusId: string | null;
}

export function parseHash(hash: string): Route {
  const h = (hash.replace(/^#/, '') || '/').split('?')[0] ?? '/';
  if (h.startsWith('/review')) return { view: 'review', tagKey: null, focusId: null };
  if (h.startsWith('/random')) return { view: 'random', tagKey: null, focusId: null };
  if (h.startsWith('/stats')) return { view: 'stats', tagKey: null, focusId: null };
  if (h.startsWith('/trash')) return { view: 'trash', tagKey: null, focusId: null };
  if (h.startsWith('/settings')) return { view: 'settings', tagKey: null, focusId: null };
  if (h.startsWith('/tags/')) return { view: 'tag', tagKey: decodeURIComponent(h.slice(6)), focusId: null };
  if (h.startsWith('/note/')) return { view: 'all', tagKey: null, focusId: decodeURIComponent(h.slice(6)) };
  return { view: 'all', tagKey: null, focusId: null };
}

export function readStored(key: string, fallback: string): string {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}
