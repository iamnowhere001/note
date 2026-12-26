/** 大模型本机缓存的分类统计与按类型清除（M104-04）：分类只读键前缀，不解析缓存值；
 * 全部清除沿用 llmCache.clearLlmCaches，保证与旧版前缀口径一致。 */
import { ANNOTATION_CACHE_PREFIX, ANNOTATION_PAIR_CACHE_PREFIX } from './annotationKeys.ts';
import { clearLlmCaches, isLlmCacheKey, type LlmCacheStorage } from './llmCache.ts';
import { WEEKLY_ANNOTATION_CACHE_PREFIX } from './weeklyAnnotation.ts';
import { WEEKLY_PAGE_CACHE_PREFIX } from './weeklyPage.ts';
import type { LlmTaskId } from './taskRegistry.ts';

const MAP_AI_CACHE_PREFIX = 'note.map.ai.';
const DOC_AI_CACHE_PREFIX = 'note.doc.ai.v1.';
const RELATED_AI_CACHE_PREFIX = 'note.related.ai.v1.';

export type LlmCacheCategory = 'annotation.single' | 'annotation.pair' | 'annotation.weekly' | 'map.insight' | 'doc.selection' | 'doc.digest' | 'related.pick' | 'weekly.page' | 'legacy';

export const LLM_CACHE_CATEGORIES: readonly LlmCacheCategory[] = [
  'annotation.single',
  'annotation.pair',
  'annotation.weekly',
  'map.insight',
  'doc.selection',
  'doc.digest',
  'related.pick',
  'weekly.page',
  'legacy',
];

/** 与任务开关联动：关闭某项时在缓存行上标「已关闭」（旧版缓存不对应任务） */
export const LLM_CACHE_CATEGORY_TASK: Record<LlmCacheCategory, LlmTaskId | null> = {
  'annotation.single': 'annotation.single',
  'annotation.pair': 'annotation.pair',
  'annotation.weekly': 'annotation.weekly',
  'map.insight': 'map.insight',
  'doc.selection': 'doc.selection',
  'doc.digest': 'doc.digest',
  'related.pick': 'related.pick',
  'weekly.page': 'weekly.page',
  legacy: null,
};

export interface LlmCacheCategoryStat {
  count: number;
  bytes: number;
}

export interface LlmCacheStats {
  total: number;
  bytes: number;
  byType: Record<LlmCacheCategory, LlmCacheCategoryStat>;
}

export interface LlmCacheAdminStorage extends LlmCacheStorage {
  getItem(key: string): string | null;
}

function defaultStorage(): LlmCacheAdminStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** 缓存键归到哪一类；不是大模型缓存返回 null（顺序：对读 → 单卡 → 周记 → 地图 → 旧版） */
export function llmCacheCategoryOf(key: string): LlmCacheCategory | null {
  if (!isLlmCacheKey(key)) return null;
  if (key.startsWith(ANNOTATION_PAIR_CACHE_PREFIX)) return 'annotation.pair';
  if (key.startsWith(ANNOTATION_CACHE_PREFIX)) return 'annotation.single';
  if (key.startsWith(WEEKLY_ANNOTATION_CACHE_PREFIX)) return 'annotation.weekly';
  if (key.startsWith(MAP_AI_CACHE_PREFIX)) return 'map.insight';
  if (key.startsWith(DOC_AI_CACHE_PREFIX)) return key.endsWith('.digest') ? 'doc.digest' : 'doc.selection';
  if (key.startsWith(RELATED_AI_CACHE_PREFIX)) return 'related.pick';
  if (key.startsWith(WEEKLY_PAGE_CACHE_PREFIX)) return 'weekly.page';
  return 'legacy';
}

function keyBytes(key: string, value: string | null): number {
  return (key.length + (value?.length ?? 0)) * 2;
}

function emptyStats(): LlmCacheStats {
  const byType = {} as Record<LlmCacheCategory, LlmCacheCategoryStat>;
  for (const category of LLM_CACHE_CATEGORIES) byType[category] = { count: 0, bytes: 0 };
  return { total: 0, bytes: 0, byType };
}

export function readLlmCacheStats(storage: LlmCacheAdminStorage | null = defaultStorage()): LlmCacheStats {
  const stats = emptyStats();
  if (!storage) return stats;
  let keys: string[] = [];
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key) keys.push(key);
    }
  } catch {
    return stats;
  }
  for (const key of keys) {
    const category = llmCacheCategoryOf(key);
    if (!category) continue;
    let value: string | null = null;
    try {
      value = storage.getItem(key);
    } catch {
      value = null;
    }
    const bytes = keyBytes(key, value);
    stats.total += 1;
    stats.bytes += bytes;
    stats.byType[category].count += 1;
    stats.byType[category].bytes += bytes;
  }
  return stats;
}

/** 清理某一类缓存，返回移除条数；存储异常时不抛出 */
export function clearLlmCacheCategory(
  category: LlmCacheCategory,
  storage: LlmCacheAdminStorage | null = defaultStorage(),
): number {
  if (!storage) return 0;
  const targets: string[] = [];
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key && llmCacheCategoryOf(key) === category) targets.push(key);
    }
  } catch {
    return 0;
  }
  let removed = 0;
  for (const key of targets) {
    try {
      storage.removeItem(key);
      removed += 1;
    } catch {
      // 单条失败不中断其余条目
    }
  }
  return removed;
}

/** 清空全部大模型缓存（含旧版前缀），返回移除条数；前缀口径沿用 llmCache.clearLlmCaches */
export function clearAllLlmCacheStats(storage: LlmCacheAdminStorage | null = defaultStorage()): number {
  return clearLlmCaches(storage);
}