import { describe, expect, it } from 'vitest';
import { reviewAgeDays, reviewEmptyInfo, summarizeReview } from './reviewSession.ts';

const NOW = new Date(2026, 11, 21, 12, 0, 0).getTime();
const DAY = 24 * 60 * 60 * 1000;

describe('回顾舞台的纯视图计算（M14-01）', () => {
  it('卡片年龄按整天向下取整，未来时间按 0', () => {
    expect(reviewAgeDays(NOW, NOW)).toBe(0);
    expect(reviewAgeDays(NOW - 7 * DAY, NOW)).toBe(7);
    expect(reviewAgeDays(NOW - 7 * DAY + 60_000, NOW)).toBe(6);
    expect(reviewAgeDays(NOW + 5 * DAY, NOW)).toBe(0);
  });

  it('汇总张数、正文字数与最早天数；富文本标记不计入字数', () => {
    const summary = summarizeReview(
      [
        { content: '**加粗**正文', createdAt: NOW - 10 * DAY },
        { content: '普通卡片', createdAt: NOW - 30 * DAY },
      ],
      NOW,
    );
    expect(summary.count).toBe(2);
    expect(summary.chars).toBe(8);
    expect(summary.oldestDays).toBe(30);
  });

  it('标签汇总：每张卡片内去重，按出现次数倒序、同次数按名称升序', () => {
    const summary = summarizeReview(
      [
        { content: '#读书 #生活 一 #读书', createdAt: NOW - 10 * DAY },
        { content: '#读书 二', createdAt: NOW - 12 * DAY },
        { content: '#产品 三', createdAt: NOW - 20 * DAY },
      ],
      NOW,
    );
    expect(summary.tags).toEqual([
      { key: '读书', name: '读书', count: 2 },
      { key: '产品', name: '产品', count: 1 },
      { key: '生活', name: '生活', count: 1 },
    ]);
  });

  it('空列表汇总为零值，不产生标签', () => {
    expect(summarizeReview([], NOW)).toEqual({ count: 0, chars: 0, oldestDays: 0, tags: [] });
  });

  it('空态等待：范围内无卡片返回 null；最早一张未满年龄给向上取整的等待天数；已满足返回 null', () => {
    expect(reviewEmptyInfo([], 7, NOW)).toEqual({ total: 0, waitDays: null });
    expect(reviewEmptyInfo([{ createdAt: NOW - 6 * DAY }, { createdAt: NOW - 1 * DAY }], 7, NOW)).toEqual({ total: 2, waitDays: 1 });
    expect(reviewEmptyInfo([{ createdAt: NOW - 6.5 * DAY }], 7, NOW)).toEqual({ total: 1, waitDays: 1 });
    expect(reviewEmptyInfo([{ createdAt: NOW - 5 * DAY }], 7, NOW)).toEqual({ total: 1, waitDays: 2 });
    expect(reviewEmptyInfo([{ createdAt: NOW + DAY }], 7, NOW)).toEqual({ total: 1, waitDays: 7 });
    expect(reviewEmptyInfo([{ createdAt: NOW - 10 * DAY }], 7, NOW)).toEqual({ total: 1, waitDays: null });
  });
});