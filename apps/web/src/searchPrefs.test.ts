import { describe, expect, it } from 'vitest';
import {
  SEARCH_PREFS_KEY,
  clearRecentSearches,
  normalizeSearchPrefs,
  readSearchPrefs,
  sortSearchHits,
  withRecentSearch,
  withSearchSort,
  writeSearchPrefs,
} from './searchPrefs.ts';

function memoryStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe('搜索偏好与结果排序', () => {
  it('损坏或缺失的偏好回落到默认相关度与空历史', () => {
    expect(normalizeSearchPrefs(null)).toEqual({ sort: 'relevance', recent: [] });
    expect(normalizeSearchPrefs({ sort: 'bad', recent: [' 睡眠 ', '', 1, '睡眠'] })).toEqual({
      sort: 'relevance',
      recent: ['睡眠'],
    });
    expect(readSearchPrefs(memoryStorage({ [SEARCH_PREFS_KEY]: '{bad json' }))).toEqual({
      sort: 'relevance',
      recent: [],
    });
  });

  it('最近搜索去重置顶、保留上限，并可一键清除', () => {
    let prefs = normalizeSearchPrefs(null);
    for (let i = 0; i < 10; i += 1) prefs = withRecentSearch(prefs, `词 ${i}`);
    expect(prefs.recent).toHaveLength(8);
    expect(prefs.recent[0]).toBe('词 9');
    prefs = withRecentSearch(prefs, '词 3');
    expect(prefs.recent[0]).toBe('词 3');
    expect(prefs.recent.filter((q) => q === '词 3')).toHaveLength(1);
    prefs = clearRecentSearches(prefs);
    expect(prefs.recent).toEqual([]);
    expect(withRecentSearch(prefs, '   ')).toBe(prefs);
  });

  it('排序偏好与历史可写入并读回', () => {
    const storage = memoryStorage();
    const next = withSearchSort(withRecentSearch(normalizeSearchPrefs(null), '睡觉'), 'time');
    writeSearchPrefs(next, storage);
    expect(readSearchPrefs(storage)).toEqual({ sort: 'time', recent: ['睡觉'] });
  });

  it('相关度按命中次数优先，时间只按创建时间倒序且同分稳定', () => {
    const hits = [
      { note: { id: 'a', createdAt: 100 }, score: 1 },
      { note: { id: 'b', createdAt: 300 }, score: 1 },
      { note: { id: 'c', createdAt: 200 }, score: 3 },
    ];
    expect(sortSearchHits(hits, 'relevance').map((h) => h.note.id)).toEqual(['c', 'b', 'a']);
    expect(sortSearchHits(hits, 'time').map((h) => h.note.id)).toEqual(['b', 'c', 'a']);
  });
});
