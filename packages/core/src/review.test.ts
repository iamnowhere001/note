import { describe, expect, it } from 'vitest';
import { reviewHashHex, selectDailyReview, type ReviewCandidate, type ReviewOptions } from './review.ts';

const NOW = new Date(2026, 11, 19, 20, 0, 0).getTime();
const DAY = 24 * 60 * 60 * 1000;

function candidates(n: number): ReviewCandidate[] {
  return Array.from({ length: n }, (_, i) => ({ id: `note-${i}`, createdAt: NOW - (i + 8) * DAY }));
}

function opts(over: Partial<ReviewOptions> = {}): ReviewOptions {
  return { now: NOW, minAgeDays: 7, count: 5, userId: 'me@example.com', salt: 0, date: '2026-12-19', ...over };
}

describe('每日回顾确定性选卡（v3.0 §3.6）', () => {
  it('同一天、同一用户、同一批候选：多次调用结果一致，且与输入顺序无关', () => {
    const list = candidates(60);
    const a = selectDailyReview(list, opts());
    const b = selectDailyReview(list, opts());
    const reversed = selectDailyReview([...list].reverse(), opts());
    expect(a).toEqual(b);
    expect(a).toEqual(reversed);
    expect(a).toHaveLength(5);
  });

  it('只选创建时间早于最短年龄的卡片；不足 N 张时返回现有的全部', () => {
    const list = [
      ...candidates(3),
      { id: 'fresh', createdAt: NOW - 2 * DAY },
      { id: 'edge-new', createdAt: NOW - 7 * DAY + 1 },
    ];
    const picked = selectDailyReview(list, opts({ count: 7 }));
    expect(picked).toHaveLength(3);
    expect(picked).not.toContain('fresh');
    expect(picked).not.toContain('edge-new');
    expect(selectDailyReview([], opts())).toEqual([]);
  });

  it('本地盐值 +1 后按同一算法重选（结果随盐值变化）', () => {
    const list = candidates(80);
    const base = selectDailyReview(list, opts({ salt: 0 }));
    const next = selectDailyReview(list, opts({ salt: 1 }));
    expect(next).toHaveLength(5);
    expect(next).not.toEqual(base);
  });

  it('不同用户或不同日期得到不同回顾组', () => {
    const list = candidates(80);
    const a = selectDailyReview(list, opts());
    const otherUser = selectDailyReview(list, opts({ userId: 'other@example.com' }));
    const otherDay = selectDailyReview(list, opts({ date: '2026-12-20' }));
    expect(otherUser).not.toEqual(a);
    expect(otherDay).not.toEqual(a);
  });

  it('哈希为 64 位 FNV-1a 且输入格式固定（跨设备可复现）', () => {
    expect(reviewHashHex('note-1', 'me@example.com', '2026-12-19')).toMatch(/^[0-9a-f]{16}$/);
    // 固定快照：算法或输入格式变化会在此暴露
    expect(reviewHashHex('note-1', 'me@example.com', '2026-12-19')).toBe('e0ab1f68ce7e2383');
    expect(reviewHashHex('note-1', 'me@example.com', '2026-12-19', 1)).not.toBe(
      reviewHashHex('note-1', 'me@example.com', '2026-12-19'),
    );
  });
});
