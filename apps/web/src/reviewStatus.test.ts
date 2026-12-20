import { describe, expect, it, vi } from 'vitest';
import { markReviewDone, type PrefsStorage } from './reviewPrefs.ts';
import { pushReviewStatus, todayReviewed, watchTodayReview } from './reviewStatus.ts';

function memStorage(): PrefsStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

describe('菜单栏「今日是否已回顾」（M7-05）', () => {
  it('只读本地记录：当天标记后才算已回顾，昨天的不算', () => {
    const s = memStorage();
    const today = new Date(2026, 11, 20, 9, 0, 0).getTime();
    expect(todayReviewed(today, s)).toBe(false);
    markReviewDone('2026-12-19', s);
    expect(todayReviewed(today, s)).toBe(false);
    markReviewDone('2026-12-20', s);
    expect(todayReviewed(today, s)).toBe(true);
  });

  it('监听状态：启动时回调一次；标记后立即回调；跨天回到「尚未回顾」；重复检查不重复回调', () => {
    vi.useFakeTimers();
    try {
      const s = memStorage();
      let now = new Date(2026, 11, 20, 23, 59, 0).getTime();
      const seen: boolean[] = [];
      const stop = watchTodayReview((v) => seen.push(v), { now: () => now, storage: s, intervalMs: 60_000 });
      expect(seen).toEqual([false]);
      markReviewDone('2026-12-20', s);
      expect(seen).toEqual([false, true]);
      markReviewDone('2026-12-20', s); // 同一天再次标记：状态没变，不重复回调
      expect(seen).toEqual([false, true]);
      now = new Date(2026, 11, 21, 0, 0, 30).getTime();
      vi.advanceTimersByTime(60_000);
      expect(seen).toEqual([false, true, false]);
      stop();
      markReviewDone('2026-12-21', s);
      expect(seen).toEqual([false, true, false]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('Web 端没有托盘：pushReviewStatus 安静返回，不抛错', async () => {
    await expect(pushReviewStatus(true)).resolves.toBeUndefined();
  });
});
