import { describe, expect, it } from 'vitest';
import { REVIEW_ABSENCE_MIN_DAYS, reviewReasonFor, weeklyTagRanking } from './reviewReason.ts';

// 2026-12-30 周三：本周从 2026-12-28（周一）00:00 起算
const NOW = new Date(2026, 11, 30, 12, 0, 0).getTime();
const DAY = 24 * 60 * 60 * 1000;
const TODAY = '2026-12-30';

function note(id: string, content: string, createdAt: number) {
  return { id, content, createdAt };
}

describe('回顾来由（M173-04）：纯本机确定性，取其一', () => {
  it('还有未回应的旧问句时优先给问句来由，压过没见与本周标签', () => {
    const reason = reviewReasonFor({
      note: note('a', '#读书 旧卡片', NOW - 60 * DAY),
      today: TODAY,
      reviewedDates: ['2026-11-01'],
      openQuestion: '这本书里哪一句最让你意外？',
      weekTags: [{ key: '读书', name: '读书', count: 2 }],
    });
    expect(reason).toEqual({ kind: 'question', text: '这本书里哪一句最让你意外？' });
  });

  it('上次回顾它已满 7 个整天时给「N 天没见」，按日历日算（跨月）', () => {
    const base = { note: note('a', '旧卡片', NOW - 60 * DAY), today: TODAY, openQuestion: null, weekTags: [] };
    expect(reviewReasonFor({ ...base, reviewedDates: ['2026-12-01'] })).toEqual({ kind: 'absence', days: 29 });
    expect(reviewReasonFor({ ...base, reviewedDates: ['2026-12-23'] })).toEqual({ kind: 'absence', days: 7 });
    // 今天刚看的记录不算「没见」：只认严格早于今天的最近一天
    expect(reviewReasonFor({ ...base, reviewedDates: ['2026-12-20', '2026-12-30'] })).toEqual({
      kind: 'absence',
      days: 10,
    });
    expect(REVIEW_ABSENCE_MIN_DAYS).toBe(7);
  });

  it('上次回顾不足 7 天或无本周同标签时不给来由；从未看过也不算「没见」', () => {
    const base = { note: note('a', '#读书 旧卡片', NOW - 60 * DAY), today: TODAY, openQuestion: null, weekTags: [] };
    expect(reviewReasonFor({ ...base, reviewedDates: ['2026-12-24'] })).toBeNull();
    expect(reviewReasonFor({ ...base, reviewedDates: undefined })).toBeNull();
    expect(reviewReasonFor({ ...base, reviewedDates: [] })).toBeNull();
    expect(
      reviewReasonFor({ ...base, reviewedDates: ['2026-12-24'], weekTags: [{ key: '读书', name: '读书', count: 1 }] }),
    ).toEqual({
      kind: 'weeklyTag',
      tag: '读书',
    });
  });

  it('本周同标签取本周出现次数最多的那个（排序由 weeklyTagRanking 给出）', () => {
    const reason = reviewReasonFor({
      note: note('a', '#读书 #产品 旧卡片', NOW - 60 * DAY),
      today: TODAY,
      reviewedDates: undefined,
      openQuestion: null,
      weekTags: [
        { key: '产品', name: '产品', count: 3 },
        { key: '读书', name: '读书', count: 1 },
      ],
    });
    expect(reason).toEqual({ kind: 'weeklyTag', tag: '产品' });
  });

  it('weeklyTagRanking 只算本周（周一 00:00 起）写下的其它笔记，按次数倒序、同次数按名称升序', () => {
    const notes = [
      note('self', '#读书 #产品 自身不算', NOW - 20 * DAY),
      note('w1', '#读书 #产品 本周一', new Date(2026, 11, 28, 0, 5, 0).getTime()),
      note('w2', '#读书 #读书 本周三', NOW - DAY),
      note('old', '#生活 上周的', new Date(2026, 11, 27, 23, 55, 0).getTime() - DAY),
      note('tie1', '#生活 本周', NOW - 2 * DAY),
    ];
    expect(weeklyTagRanking(notes, NOW, 'self')).toEqual([
      { key: '读书', name: '读书', count: 2 },
      { key: '产品', name: '产品', count: 1 },
      { key: '生活', name: '生活', count: 1 },
    ]);
  });
});
