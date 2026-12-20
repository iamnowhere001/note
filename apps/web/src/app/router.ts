/** Hash 路由与本地偏好读取（纯函数，无 React 依赖） */
import type { NavKey } from '../components/Sidebar.tsx';

export interface Route {
  view: NavKey;
  tagKey: string | null;
  focusId: string | null;
  topicId: string | null;
}

/** 手动改错的 hash（非法百分号编码）不能让整个应用崩溃：解码失败时退回原文 */
function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

export function parseHash(hash: string): Route {
  const h = (hash.replace(/^#/, '') || '/').split('?')[0] ?? '/';
  if (h.startsWith('/review')) return { view: 'review', tagKey: null, focusId: null, topicId: null };
  if (h.startsWith('/weekly')) return { view: 'weekly', tagKey: null, focusId: null, topicId: null };
  if (h.startsWith('/conflicts')) return { view: 'conflicts', tagKey: null, focusId: null, topicId: null };
  if (h.startsWith('/random')) return { view: 'random', tagKey: null, focusId: null, topicId: null };
  if (h.startsWith('/stats')) return { view: 'stats', tagKey: null, focusId: null, topicId: null };
  if (h.startsWith('/capsules')) return { view: 'capsules', tagKey: null, focusId: null, topicId: null };
  if (h.startsWith('/onthisday')) return { view: 'onthisday', tagKey: null, focusId: null, topicId: null };
  if (h.startsWith('/trash')) return { view: 'trash', tagKey: null, focusId: null, topicId: null };
  if (h.startsWith('/settings')) return { view: 'settings', tagKey: null, focusId: null, topicId: null };
  if (h.startsWith('/topic/')) {
    const id = safeDecode(h.slice(7));
    if (id.length > 0) return { view: 'topic', tagKey: null, focusId: null, topicId: id };
  }
  if (h.startsWith('/tags/')) return { view: 'tag', tagKey: safeDecode(h.slice(6)), focusId: null, topicId: null };
  if (h.startsWith('/note/')) return { view: 'all', tagKey: null, focusId: safeDecode(h.slice(6)), topicId: null };
  return { view: 'all', tagKey: null, focusId: null, topicId: null };
}

export function readStored(key: string, fallback: string): string {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}
