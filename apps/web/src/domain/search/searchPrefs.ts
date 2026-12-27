/** 搜索偏好（设备本地）：最近搜索（只存本机、可整批清除或单条移除）与结果排序方式。纯函数，无 IO。 */
import { createLocalJsonPref, defaultPrefStorage, type PrefStorage } from '../prefs/localPref.ts';

export type SearchSort = 'relevance' | 'time';

export interface SearchPrefs {
  sort: SearchSort;
  recent: string[];
}

export const SEARCH_PREFS_KEY = 'note.search.prefs';
export const MAX_RECENT_SEARCHES = 8;
const MAX_QUERY_CHARS = 120;

export const DEFAULT_SEARCH_PREFS: SearchPrefs = { sort: 'relevance', recent: [] };

function cleanQuery(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, MAX_QUERY_CHARS);
}

export function normalizeSearchPrefs(raw: unknown): SearchPrefs {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { sort: 'relevance', recent: [] };
  const rec = raw as Record<string, unknown>;
  const sort: SearchSort = rec.sort === 'time' ? 'time' : 'relevance';
  const seen = new Set<string>();
  const recent: string[] = [];
  if (Array.isArray(rec.recent)) {
    for (const item of rec.recent) {
      const q = cleanQuery(item);
      if (!q || seen.has(q)) continue;
      seen.add(q);
      recent.push(q);
      if (recent.length >= MAX_RECENT_SEARCHES) break;
    }
  }
  return { sort, recent };
}

const searchPref = createLocalJsonPref<SearchPrefs>(SEARCH_PREFS_KEY, normalizeSearchPrefs, () =>
  normalizeSearchPrefs(null),
);

export function readSearchPrefs(storage: PrefStorage | null = defaultPrefStorage()): SearchPrefs {
  return searchPref.read(storage);
}

export function writeSearchPrefs(prefs: SearchPrefs, storage: PrefStorage | null = defaultPrefStorage()): void {
  searchPref.write(prefs, storage);
}

export function withRecentSearch(prefs: SearchPrefs, query: string): SearchPrefs {
  const q = cleanQuery(query);
  if (!q) return prefs;
  const recent = [q, ...prefs.recent.filter((item) => item !== q)].slice(0, MAX_RECENT_SEARCHES);
  return { ...prefs, recent };
}

export function withSearchSort(prefs: SearchPrefs, sort: SearchSort): SearchPrefs {
  return prefs.sort === sort ? prefs : { ...prefs, sort };
}

export function clearRecentSearches(prefs: SearchPrefs): SearchPrefs {
  return prefs.recent.length === 0 ? prefs : { ...prefs, recent: [] };
}

/** 移除一条最近搜索：只删命中词条并保留其余顺序；未命中或空白返回原引用（不触发写入） */
export function removeRecentSearch(prefs: SearchPrefs, query: string): SearchPrefs {
  const q = cleanQuery(query);
  if (!q || !prefs.recent.includes(q)) return prefs;
  return { ...prefs, recent: prefs.recent.filter((item) => item !== q) };
}

interface SortableHit {
  note: { id: string; createdAt: number };
  score: number;
}

/** 相关度：命中次数降序 → 时间降序 → id 升序；时间：仅时间降序 → id 升序 */
export function sortSearchHits<T extends SortableHit>(hits: T[], sort: SearchSort): T[] {
  return [...hits].sort((a, b) => {
    if (sort === 'relevance' && b.score !== a.score) return b.score - a.score;
    if (b.note.createdAt !== a.note.createdAt) return b.note.createdAt - a.note.createdAt;
    if (a.note.id === b.note.id) return 0;
    return a.note.id < b.note.id ? -1 : 1;
  });
}
