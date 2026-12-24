import { describe, expect, it } from 'vitest';
import type { NoteView } from './view.ts';
import { growthLadder, hourPeriodOf, monthPulse, rhythmProfile, todayCount, topTagShare } from './statsInsights.ts';

const NOW = new Date(2026, 11, 21, 15, 0, 0).getTime();

function at(y: number, m: number, d: number, h = 10): number {
  return new Date(y, m - 1, d, h, 0).getTime();
}

function note(id: string, createdAt: number, content = '字', over: Partial<NoteView> = {}): NoteView {
  return { id, content, createdAt, pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [], ...over };
}

describe('成长台阶', () => {
  it('未起步时下一阶是 1 天，进度为 0', () => {
    const ladder = growthLadder(0);
    expect(ladder.steps.map((s) => s.achieved)).toEqual([false, false, false, false, false, false]);
    expect(ladder).toMatchObject({ nextDays: 1, remaining: 1, reached: -1 });
    expect(ladder.steps[0]?.progress).toBe(0);
  });

  it('落在两阶之间：标记已抵达最高阶与下一阶进度', () => {
    const ladder = growthLadder(654);
    expect(ladder.steps.map((s) => s.achieved)).toEqual([true, true, true, true, true, false]);
    expect(ladder.steps[4]?.current).toBe(true);
    expect(ladder).toMatchObject({ nextDays: 1000, remaining: 346, reached: 4 });
    expect(ladder.steps[5]?.progress).toBeCloseTo((654 - 365) / (1000 - 365), 5);
  });

  it('正好踩在里程碑上：当前阶是该里程碑，进度 0', () => {
    const ladder = growthLadder(30);
    expect(ladder.steps[2]?.achieved).toBe(true);
    expect(ladder.steps[2]?.current).toBe(true);
    expect(ladder).toMatchObject({ nextDays: 100, remaining: 70, reached: 2 });
    expect(ladder.steps[3]?.progress).toBe(0);
  });

  it('全部抵达：没有下一阶', () => {
    const ladder = growthLadder(1200);
    expect(ladder.nextDays).toBeNull();
    expect(ladder.remaining).toBe(0);
    expect(ladder.steps.every((s) => s.achieved)).toBe(true);
    expect(ladder.steps[5]?.current).toBe(true);
  });
});

describe('记录节律画像', () => {
  it('按时段归类：上午/午后/傍晚到睡前/深夜', () => {
    expect(hourPeriodOf(5)).toBe('morning');
    expect(hourPeriodOf(11)).toBe('morning');
    expect(hourPeriodOf(12)).toBe('afternoon');
    expect(hourPeriodOf(17)).toBe('afternoon');
    expect(hourPeriodOf(18)).toBe('evening');
    expect(hourPeriodOf(22)).toBe('evening');
    expect(hourPeriodOf(23)).toBe('night');
    expect(hourPeriodOf(4)).toBe('night');
  });

  it('找出峰值小时、峰值时段及占比、峰值星期', () => {
    const hours = Array.from({ length: 24 }, () => 0);
    hours[21] = 3;
    hours[9] = 2;
    hours[23] = 2;
    const weekdays = [1, 2, 5, 1, 0, 0, 1];
    const profile = rhythmProfile(hours, weekdays);
    expect(profile).toMatchObject({
      peakHour: 21,
      peakHourCount: 3,
      peakPeriod: 'evening',
      peakWeekday: 2,
      peakWeekdayCount: 5,
      total: 7,
    });
    expect(profile.peakPeriodShare).toBeCloseTo(3 / 7, 5);
  });

  it('没有记录时峰值为 null，占比为 0', () => {
    const profile = rhythmProfile(Array.from({ length: 24 }, () => 0), Array.from({ length: 7 }, () => 0));
    expect(profile).toMatchObject({
      peakHour: null,
      peakHourCount: 0,
      peakPeriod: null,
      peakPeriodShare: 0,
      peakWeekday: null,
      peakWeekdayCount: 0,
      total: 0,
    });
  });
});

describe('月度变化与今日/主题', () => {
  it('取本月与上月条数与字数，跨年连续', () => {
    const notes = [
      note('a', at(2025, 12, 5), '一二'),
      note('b', at(2026, 1, 3), '三四五'),
      note('c', at(2026, 1, 9), '六'),
      note('x', at(2026, 1, 4), '删', { deletedAt: NOW }),
    ];
    expect(monthPulse(notes, at(2026, 1, 20))).toEqual({
      currentCount: 2,
      previousCount: 1,
      currentChars: 4,
      previousChars: 2,
    });
  });

  it('今天笔记数只统计未删除且落在本地当天的笔记', () => {
    const notes = [note('a', at(2026, 12, 21, 8)), note('b', at(2026, 12, 21, 23)), note('c', at(2026, 12, 20)), note('x', at(2026, 12, 21, 9), '删', { deletedAt: NOW })];
    expect(todayCount(notes, NOW)).toBe(2);
  });

  it('最高频标签取排序后的第一名并给出占比', () => {
    expect(topTagShare([])).toBeNull();
    expect(topTagShare([{ name: '读书', count: 3 }, { name: '产品', count: 1 }])).toEqual({ name: '读书', count: 3, share: 0.75 });
  });
});
