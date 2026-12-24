/** 文档本机偏好（M66-03 / M68-01）：全部写入 local_meta，不进同步/导出/备份。 */
import type { DocsStore } from '@note/sync';
import { isDocsSortKey, type DocsSortKey } from './kbView.ts';

export const DOCS_LAST_READ = 'docs_last_read';
export const DOCS_VIEW_MODE = 'docs_view_mode';
export const DOCS_OUTLINE_OPEN = 'docs_outline_open';
export const DOCS_TYPEWRITER = 'docs_typewriter';
export const DOCS_PARAGRAPH_FOCUS = 'docs_paragraph_focus';
export const DOCS_PINNED_COLLAPSED = 'docs_pinned_collapsed';
export const docsTreeStateKey = (kbId: string): string => `docs_tree_state:${kbId}`;
export const docsSortKeyOf = (kbId: string): string => `docs_sort:${kbId}`;
export const docsHomeCollapsedKey = (kbId: string): string => `docs_home_collapsed:${kbId}`;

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
  /** 树滚动位置（按知识库记本机） */
  scrollTop?: number;
}

export function readDocsTreeState(store: DocsStore, kbId: string): DocsTreeState {
  const value = readJson<DocsTreeState>(store, docsTreeStateKey(kbId), { expanded: [] });
  if (!value || !Array.isArray(value.expanded)) return { expanded: [] };
  return {
    expanded: value.expanded.filter((x): x is string => typeof x === 'string'),
    ...(Array.isArray(value.collapsed)
      ? { collapsed: value.collapsed.filter((x): x is string => typeof x === 'string') }
      : {}),
    ...(typeof value.scrollTop === 'number' && Number.isFinite(value.scrollTop) && value.scrollTop >= 0
      ? { scrollTop: value.scrollTop }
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
  // 默认展开大纲（语雀式）：只有用户主动折叠后才记住 false
  const raw = store.getLocalMeta(DOCS_OUTLINE_OPEN);
  return raw === null ? true : raw === 'true';
}

export function writeDocsOutlineOpen(store: DocsStore, open: boolean): void {
  store.putLocalMeta(DOCS_OUTLINE_OPEN, String(open));
}

/** 每库树排序偏好：手动 / 标题 / 最近更新 / 创建时间（默认手动） */
export function readDocsSortKey(store: DocsStore, kbId: string): DocsSortKey {
  const raw = store.getLocalMeta(docsSortKeyOf(kbId));
  return isDocsSortKey(raw) ? raw : 'manual';
}

export function writeDocsSortKey(store: DocsStore, kbId: string, key: DocsSortKey): void {
  store.putLocalMeta(docsSortKeyOf(kbId), key);
}

/** 打字机模式（M68-04）：全局偏好，默认关 */
export function readDocsTypewriter(store: DocsStore): boolean {
  return store.getLocalMeta(DOCS_TYPEWRITER) === 'true';
}

export function writeDocsTypewriter(store: DocsStore, on: boolean): void {
  store.putLocalMeta(DOCS_TYPEWRITER, String(on));
}

/** 段落聚焦（M68-04）：全局偏好，默认关 */
export function readDocsParagraphFocus(store: DocsStore): boolean {
  return store.getLocalMeta(DOCS_PARAGRAPH_FOCUS) === 'true';
}

export function writeDocsParagraphFocus(store: DocsStore, on: boolean): void {
  store.putLocalMeta(DOCS_PARAGRAPH_FOCUS, String(on));
}

/** 总览「常用」区折叠（P0-1）：全局本机偏好，默认展开 */
export function readDocsPinnedCollapsed(store: DocsStore): boolean {
  return store.getLocalMeta(DOCS_PINNED_COLLAPSED) === 'true';
}

export function writeDocsPinnedCollapsed(store: DocsStore, collapsed: boolean): void {
  store.putLocalMeta(DOCS_PINNED_COLLAPSED, String(collapsed));
}

/** 知识库首页目录折叠集合（P0-2）：按库记本机，存显式折叠的父文档 id；损坏或非数组回落空 */
export function readDocsHomeCollapsed(store: DocsStore, kbId: string): string[] {
  const value = readJson<unknown>(store, docsHomeCollapsedKey(kbId), []);
  if (!Array.isArray(value)) return [];
  return value.filter((x): x is string => typeof x === 'string');
}

export function writeDocsHomeCollapsed(store: DocsStore, kbId: string, ids: readonly string[]): void {
  writeJson(store, docsHomeCollapsedKey(kbId), [...new Set(ids)]);
}
