import { describe, expect, it } from 'vitest';
import {
  LLM_CACHE_CATEGORIES,
  LLM_CACHE_CATEGORY_TASK,
  clearAllLlmCacheStats,
  clearLlmCacheCategory,
  llmCacheCategoryOf,
  readLlmCacheStats,
  type LlmCacheAdminStorage,
} from './cacheAdmin.ts';

function memStorage(initial: Record<string, string>): LlmCacheAdminStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    get length() {
      return data.size;
    },
    key: (index) => [...data.keys()][index] ?? null,
    getItem: (key) => data.get(key) ?? null,
    removeItem: (key) => void data.delete(key),
  };
}

const SAMPLE: Record<string, string> = {
  'note.annot.v2.n1.aaaaaaaa': 'one',
  'note.annot.v2.n2.bbbbbbbb': 'two',
  'note.annot.v2.pair.n1.n2.cccc': 'pair',
  'note.annot.week.v1.2026-12-21.dddd': 'week',
  'note.map.ai.k1': 'map',
  'note.walk.guide.n1.old': 'legacy',
  'note.llm.apiKey': 'secret',
  'note.smart.related': 'off',
};

describe('大模型缓存分类统计与清除（M104-04）：只动大模型缓存', () => {
  it('按键前缀归五类：对读优先于单卡，周记与地图独立，旧版漫步归 legacy；其它键返回 null', () => {
    expect(llmCacheCategoryOf('note.annot.v2.pair.n1.n2.cccc')).toBe('annotation.pair');
    expect(llmCacheCategoryOf('note.annot.v2.n1.aaaaaaaa')).toBe('annotation.single');
    expect(llmCacheCategoryOf('note.annot.week.v1.2026-12-21.dddd')).toBe('annotation.weekly');
    expect(llmCacheCategoryOf('note.map.ai.k1')).toBe('map.insight');
    expect(llmCacheCategoryOf('note.walk.guide.n1.old')).toBe('legacy');
    expect(llmCacheCategoryOf('note.llm.apiKey')).toBeNull();
    expect(llmCacheCategoryOf('note.smart.related')).toBeNull();
    expect(LLM_CACHE_CATEGORIES).toHaveLength(5);
    expect(LLM_CACHE_CATEGORY_TASK.legacy).toBeNull();
  });

  it('统计条数与字节数（键 + 值按 UTF-16 估算），不碰其它键', () => {
    const s = memStorage(SAMPLE);
    const stats = readLlmCacheStats(s);
    expect(stats.total).toBe(6);
    expect(stats.byType['annotation.single'].count).toBe(2);
    expect(stats.byType['annotation.pair'].count).toBe(1);
    expect(stats.byType['annotation.weekly'].count).toBe(1);
    expect(stats.byType['map.insight'].count).toBe(1);
    expect(stats.byType.legacy.count).toBe(1);
    expect(stats.byType['annotation.single'].bytes).toBe(
      ('note.annot.v2.n1.aaaaaaaa'.length + 'one'.length + 'note.annot.v2.n2.bbbbbbbb'.length + 'two'.length) * 2,
    );
    expect(stats.bytes).toBeGreaterThan(stats.byType['annotation.single'].bytes);
  });

  it('按类型清除只清该类并返回条数；全部清除含旧版前缀，其它键保留', () => {
    const s = memStorage(SAMPLE);
    expect(clearLlmCacheCategory('annotation.single', s)).toBe(2);
    expect(readLlmCacheStats(s).total).toBe(4);
    expect(s.data.has('note.annot.v2.pair.n1.n2.cccc')).toBe(true);
    expect(clearLlmCacheCategory('annotation.pair', s)).toBe(1);
    expect(clearLlmCacheCategory('annotation.weekly', s)).toBe(1);
    expect(clearLlmCacheCategory('map.insight', s)).toBe(1);
    expect(clearLlmCacheCategory('legacy', s)).toBe(1);
    expect(readLlmCacheStats(s).total).toBe(0);

    const s2 = memStorage(SAMPLE);
    expect(clearAllLlmCacheStats(s2)).toBe(6);
    expect([...s2.data.keys()].sort()).toEqual(['note.llm.apiKey', 'note.smart.related']);
    expect(clearAllLlmCacheStats(s2)).toBe(0);
  });

  it('空存储与损坏存储安全返回 0 / 空统计', () => {
    expect(readLlmCacheStats(null)).toMatchObject({ total: 0, bytes: 0 });
    expect(clearLlmCacheCategory('annotation.single', null)).toBe(0);
    expect(clearAllLlmCacheStats(null)).toBe(0);
    const broken: LlmCacheAdminStorage = {
      length: 2,
      key: () => {
        throw new Error('denied');
      },
      getItem: () => null,
      removeItem: () => undefined,
    };
    expect(readLlmCacheStats(broken).total).toBe(0);
    expect(clearAllLlmCacheStats(broken)).toBe(0);
  });
});