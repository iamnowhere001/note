/** 保存的搜索（主题）：存于同步 settings.value.savedSearches，见 ADR-0011。纯函数，无 IO。 */
import { parseSearchQuery } from '@note/core';

export interface SavedSearch {
  id: string;
  name: string;
  query: string;
  createdAt: number;
}

/** 侧栏展示用：保存的搜索 + 实时命中数 */
export interface TopicWithCount extends SavedSearch {
  count: number;
}

export const SAVED_SEARCHES_SETTING_KEY = 'savedSearches';
export const MAX_SAVED_SEARCHES = 20;
export const MAX_TOPIC_NAME_CHARS = 24;
export const MAX_TOPIC_QUERY_CHARS = 120;

export type TopicError = 'empty-name' | 'name-too-long' | 'empty-query' | 'query-too-long' | 'duplicate' | 'limit' | 'not-found';

export type TopicAddResult =
  | { ok: true; list: SavedSearch[]; item: SavedSearch }
  | { ok: false; error: TopicError };

export type TopicRenameResult = { ok: true; list: SavedSearch[] } | { ok: false; error: TopicError };

export type TopicRemoveResult =
  | { ok: true; list: SavedSearch[]; removed: SavedSearch }
  | { ok: false; error: TopicError };

function collapseWhitespace(raw: string): string {
  return raw.trim().replace(/\s+/gu, ' ');
}

export function validateTopicName(raw: string): { name: string } | { error: TopicError } {
  const name = collapseWhitespace(raw);
  if (name.length === 0) return { error: 'empty-name' };
  if ([...name].length > MAX_TOPIC_NAME_CHARS) return { error: 'name-too-long' };
  return { name };
}

export function validateTopicQuery(raw: string): { query: string } | { error: TopicError } {
  const query = collapseWhitespace(raw);
  if (query.length === 0) return { error: 'empty-query' };
  if ([...query].length > MAX_TOPIC_QUERY_CHARS) return { error: 'query-too-long' };
  const f = parseSearchQuery(query);
  const hasCondition =
    f.terms.length > 0 ||
    f.tag !== null ||
    f.hasImage ||
    f.pinnedOnly ||
    f.after !== null ||
    f.before !== null;
  if (!hasCondition) return { error: 'empty-query' };
  return { query };
}

function cleanEntry(raw: unknown): SavedSearch | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  if (typeof rec.id !== 'string' || rec.id.trim().length === 0) return null;
  const name = validateTopicName(typeof rec.name === 'string' ? rec.name : '');
  if ('error' in name) return null;
  const query = validateTopicQuery(typeof rec.query === 'string' ? rec.query : '');
  if ('error' in query) return null;
  const createdAt = typeof rec.createdAt === 'number' && Number.isFinite(rec.createdAt) ? rec.createdAt : 0;
  return { id: rec.id.trim(), name: name.name, query: query.query, createdAt };
}

/** 从 settings.value 读取主题列表：损坏 / 重复条目静默忽略，截断到上限 */
export function readSavedSearches(value: Record<string, unknown> | null | undefined): SavedSearch[] {
  const raw = value?.[SAVED_SEARCHES_SETTING_KEY];
  if (!Array.isArray(raw)) return [];
  const out: SavedSearch[] = [];
  const ids = new Set<string>();
  const queries = new Set<string>();
  for (const item of raw) {
    const entry = cleanEntry(item);
    if (!entry || ids.has(entry.id) || queries.has(entry.query)) continue;
    ids.add(entry.id);
    queries.add(entry.query);
    out.push(entry);
    if (out.length >= MAX_SAVED_SEARCHES) break;
  }
  return out;
}

/** 写回 settings.value（保留其它键）；没有任何主题时删除 savedSearches 键 */
export function writeSavedSearches(
  value: Record<string, unknown> | null | undefined,
  list: readonly SavedSearch[],
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...(value ?? {}) };
  const cleaned = readSavedSearches({ [SAVED_SEARCHES_SETTING_KEY]: list });
  if (cleaned.length === 0) delete next[SAVED_SEARCHES_SETTING_KEY];
  else next[SAVED_SEARCHES_SETTING_KEY] = cleaned;
  return next;
}

export function addSavedSearch(
  list: readonly SavedSearch[],
  input: { id: string; name: string; query: string; createdAt: number },
): TopicAddResult {
  const name = validateTopicName(input.name);
  if ('error' in name) return { ok: false, error: name.error };
  const query = validateTopicQuery(input.query);
  if ('error' in query) return { ok: false, error: query.error };
  if (list.some((t) => t.query === query.query)) return { ok: false, error: 'duplicate' };
  if (list.length >= MAX_SAVED_SEARCHES) return { ok: false, error: 'limit' };
  const item: SavedSearch = { id: input.id, name: name.name, query: query.query, createdAt: input.createdAt };
  return { ok: true, list: [...list, item], item };
}

export function renameSavedSearch(list: readonly SavedSearch[], id: string, rawName: string): TopicRenameResult {
  const name = validateTopicName(rawName);
  if ('error' in name) return { ok: false, error: name.error };
  const idx = list.findIndex((t) => t.id === id);
  if (idx === -1) return { ok: false, error: 'not-found' };
  const cur = list[idx]!;
  if (cur.name === name.name) return { ok: true, list: [...list] };
  const next = list.slice();
  next[idx] = { ...cur, name: name.name };
  return { ok: true, list: next };
}

export function removeSavedSearch(list: readonly SavedSearch[], id: string): TopicRemoveResult {
  const idx = list.findIndex((t) => t.id === id);
  if (idx === -1) return { ok: false, error: 'not-found' };
  const removed = list[idx]!;
  return { ok: true, list: list.filter((t) => t.id !== id), removed };
}

export function newTopicId(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return `topic-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
