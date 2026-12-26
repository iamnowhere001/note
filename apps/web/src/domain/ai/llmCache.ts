/** 大模型本机缓存的统一清理入口（ADR-0032 / ADR-0033）：只清大模型批注/解读，不碰笔记与其它本机偏好
 *  - `note.annot.` 覆盖批注缓存 v2 / v3 与周记 v1 / v2 前缀；`note.walk.guide.` 是旧版漫步批注前缀（不再读取，仅保留可清） */
export const LLM_CACHE_PREFIXES = ['note.annot.', 'note.walk.guide.', 'note.map.ai.', 'note.doc.ai.v1.', 'note.related.ai.v1.', 'note.weekly.page.v1.'] as const;

export interface LlmCacheStorage {
  readonly length: number;
  key(index: number): string | null;
  removeItem(key: string): void;
}

function defaultStorage(): LlmCacheStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function isLlmCacheKey(key: string): boolean {
  return LLM_CACHE_PREFIXES.some((prefix) => key.startsWith(prefix));
}

/** 清除本机所有大模型缓存，返回成功移除的条目数；存储异常时尽量清理并返回已清理数量 */
export function clearLlmCaches(storage: LlmCacheStorage | null = defaultStorage()): number {
  if (!storage) return 0;
  const keys: string[] = [];
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key && isLlmCacheKey(key)) keys.push(key);
    }
  } catch {
    return 0;
  }
  let removed = 0;
  for (const key of keys) {
    try {
      storage.removeItem(key);
      removed += 1;
    } catch {
      // 单条清理失败不中断其余条目
    }
  }
  return removed;
}