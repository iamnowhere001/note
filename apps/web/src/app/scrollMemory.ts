/**
 * 笔记流滚动位置记忆（M184-01）：按视图 key 记住 .feed-scroll 的滚动位置，返回看过的筛选 / 标签时恢复原位；
 * 位置为 0 视为无记忆（新进入回到顶部）。纯数据容器，不碰 DOM，可单测。
 */
export interface ScrollMemory {
  save(key: string, top: number): void;
  restore(key: string): number;
}

export function createScrollMemory(): ScrollMemory {
  const positions = new Map<string, number>();
  return {
    save(key, top) {
      const y = Math.max(0, Math.round(top));
      if (y > 0) positions.set(key, y);
      else positions.delete(key);
    },
    restore(key) {
      return positions.get(key) ?? 0;
    },
  };
}
