/** 文档本机偏好（M66-03）：全部写入 local_meta，不进同步/导出/备份。 */
import type { DocsStore } from '@note/sync';

export const DOCS_LAST_READ = 'docs_last_read';
export const DOCS_VIEW_MODE = 'docs_view_mode';
export const DOCS_OUTLINE_OPEN = 'docs_outline_open';
export const docsTreeStateKey = (kbId: string): string => `docs_tree_state:${kbId}`;

export interface DocsLastRead {
  kbId: string;
  docId: string;
  updatedAt: number;
  scrollTop?: number;
}

function readJson<T>(store: DocsStore, key: string, fallback: T): T {
  const raw = store.getLocalMeta(key);
  if (raw === null) return fallback;
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed === null ? fallback : (parsed as T);
  } catch {
    return fallback;
  }
}

function writeJson(store: DocsStore, key: string, value: unknown): void {
  store.putLocalMeta(key, JSON.stringify(value));
}

export function readDocsLastRead(store: DocsStore): DocsLastRead | null {
  const value = readJson<DocsLastRead | null>(store, DOCS_LAST_READ, null);
  if (!value || typeof value !== 'object') return null;
  if (typeof value.kbId !== 'string' || typeof value.docId !== 'string' || typeof value.updatedAt !== 'number') return null;
  return value;
}

export function writeDocsLastRead(store: DocsStore, value: DocsLastRead): void {
  writeJson(store, DOCS_LAST_READ, value);
}

export interface DocsTreeState {
  expanded: string[];
  collapsed?: string[];
}

export function readDocsTreeState(store: DocsStore, kbId: string): DocsTreeState {
  const value = readJson<DocsTreeState>(store, docsTreeStateKey(kbId), { expanded: [] });
  if (!value || !Array.isArray(value.expanded)) return { expanded: [] };
  return {
    expanded: value.expanded.filter((x): x is string => typeof x === 'string'),
    ...(Array.isArray(value.collapsed)
      ? { collapsed: value.collapsed.filter((x): x is string => typeof x === 'string') }
      : {}),
  };
}

export function writeDocsTreeState(store: DocsStore, kbId: string, state: DocsTreeState): void {
  writeJson(store, docsTreeStateKey(kbId), state);
}

export function readDocsViewMode(store: DocsStore): 'tree' | 'list' {
  const raw = store.getLocalMeta(DOCS_VIEW_MODE);
  return raw === JSON.stringify('list') || raw === 'list' ? 'list' : 'tree';
}

export function writeDocsViewMode(store: DocsStore, mode: 'tree' | 'list'): void {
  store.putLocalMeta(DOCS_VIEW_MODE, mode);
}

export function readDocsOutlineOpen(store: DocsStore): boolean {
  return store.getLocalMeta(DOCS_OUTLINE_OPEN) === 'true';
}

export function writeDocsOutlineOpen(store: DocsStore, open: boolean): void {
  store.putLocalMeta(DOCS_OUTLINE_OPEN, String(open));
}
