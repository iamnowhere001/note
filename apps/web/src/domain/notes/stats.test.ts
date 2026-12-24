import { describe, expect, it } from 'vitest';
import type { NoteView } from './view.ts';
import {
  computeOverview,
  hourSeries,
  latestActiveMonth,
  lengthSeries,
  monthDetail,
  monthlySeries,
  peakIndex,
  shiftDateKey,
  shiftMonthKey,
  weekHourMatrix,
  weekdaySeries,
  yearSeries,
} from './stats.ts';

const NOW = new Date(2026, 11, 21, 15, 0, 0).getTime(); // 本地时间 2026-12-21 15:00（周一）

function at(y: number, m: number, d: number, h = 10, min = 0): number {
  return new Date(y, m - 1, d, h, min).getTime();
}

function note(id: string, createdAt: number, content = '字', over: Partial<NoteView> = {}): NoteView {
  return { id, content, createdAt, pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [], ...over };
}

describe('统计概览（M21-01）', () => {
  it('排除已删除笔记，统计总数、字数、记录天数、单日峰值与日期、平均每条字数', () => {
    const notes = [
      note('a', at(2026, 12, 21, 9), '一二三'),
      note('b', at(2026, 12, 21, 10), '四五六七八'),
      note('c', at(2026, 12, 20), '九'),
      note('d', at(2026, 12, 18), '十十'),
      note('e', at(2026, 12, 21, 11), '删除的笔记', { deletedAt: NOW }),
    ];
    expect(computeOverview(notes, NOW)).toEqual({
      total: 4,
      chars: 11,
      days: 3,
      currentStreak: 2,
      longestStreak: 2,
      maxDayCount: 2,
      maxDayCountDate: '2026-12-21',
      maxDayChars: 8,
      maxDayCharsDate: '2026-12-21',
      avgChars: 3,
      firstDate: '2026-12-18',
      latestDate: '2026-12-21',
    });
  });

  it('空列表：全部为 0，日期为 null', () => {
    expect(computeOverview([], NOW)).toMatchObject({
      total: 0,
      chars: 0,
      days: 0,
      currentStreak: 0,
      longestStreak: 0,
      maxDayCount: 0,
      maxDayCountDate: null,
      maxDayChars: 0,
      maxDayCharsDate: null,
      avgChars: 0,
      firstDate: null,
      latestDate: null,
    });
  });

  it('连续记录：今天没写但昨天写了仍算当前连续；断档归零；最长连续取历史最大', () => {
    // 19、20 连续，21（今天）没写 → 当前连续 2
    const two = [note('a', at(2026, 12, 19)), note('b', at(2026, 12, 20))];
    expect(computeOverview(two, NOW)).toMatchObject({ currentStreak: 2, longestStreak: 2 });

    // 17 号一条、18 号断档、19–20 连续 → 当前连续 2、最长也是 2
    const broken = [note('a', at(2026, 12, 17)), note('b', at(2026, 12, 19)), note('c', at(2026, 12, 20))];
    expect(computeOverview(broken, NOW)).toMatchObject({ currentStreak: 2, longestStreak: 2 });

    // 11 月连续 4 天，历史最长 4；最近一次在 12 月 10 日，当前连续 0
    const old = [
      note('a', at(2026, 11, 10)),
      note('b', at(2026, 11, 11)),
      note('c', at(2026, 11, 12)),
      note('d', at(2026, 11, 13)),
      note('e', at(2026, 12, 10)),
    ];
    expect(computeOverview(old, NOW)).toMatchObject({ currentStreak: 0, longestStreak: 4 });
  });
});

describe('月度记录详情（M21-01）', () => {
  it('返回整月每一天的条数与字数，并给出月度五项指标', () => {
    const notes = [
      note('nov', at(2026, 11, 30), '上月'),
      note('a', at(2026, 12, 1, 8), '一二三'),
      note('b', at(2026, 12, 31, 23), '一二三四五六七八九十'),
      note('c', at(2026, 12, 31, 23, 30), '字'),
    ];
    const detail = monthDetail(notes, '2026-12');
    expect(detail.days).toHaveLength(31);
    expect(detail.total).toBe(3);
    expect(detail.chars).toBe(3 + 10 + 1);
    expect(detail.activeDays).toBe(2);
    expect(detail.maxDayCount).toBe(2);
    expect(detail.maxDayChars).toBe(11);
    expect(detail.days[0]).toEqual({ date: '2026-12-01', day: 1, count: 1, chars: 3 });
    expect(detail.days[30]).toEqual({ date: '2026-12-31', day: 31, count: 2, chars: 11 });
    expect(detail.days[1]).toEqual({ date: '2026-12-02', day: 2, count: 0, chars: 0 });
  });

  it('闰年 2 月 29 天；空月份全为 0', () => {
    expect(monthDetail([], '2024-02').days).toHaveLength(29);
    const empty = monthDetail([], '2026-04');
    expect(empty.days).toHaveLength(30);
    expect(empty).toMatchObject({ total: 0, chars: 0, activeDays: 0, maxDayCount: 0, maxDayChars: 0 });
  });

  it('最近有记录的月份：按年查找，无记录返回 null', () => {
    const notes = [note('a', at(2025, 3, 2)), note('b', at(2025, 9, 18)), note('c', at(2026, 1, 5)), note('x', at(2025, 11, 1), '删', { deletedAt: NOW })];
    expect(latestActiveMonth(notes, 2025)).toBe(9);
    expect(latestActiveMonth(notes, 2026)).toBe(1);
    expect(latestActiveMonth(notes, 2024)).toBeNull();
  });
});

describe('趋势序列（M21-01）', () => {
  it('年度月度序列：12 个月条数与字数，空月为 0', () => {
    const notes = [note('a', at(2026, 11, 2), '一二三'), note('b', at(2026, 11, 20), '四'), note('c', at(2026, 12, 1), '五六七八九十')];
    const series = yearSeries(notes, 2026);
    expect(series).toHaveLength(12);
    expect(series[0]).toEqual({ key: '2026-01', label: '1月', count: 0, chars: 0 });
    expect(series[10]).toEqual({ key: '2026-11', label: '11月', count: 2, chars: 4 });
    expect(series[11]).toEqual({ key: '2026-12', label: '12月', count: 1, chars: 6 });
  });

  it('最近 12 个月序列跨年正确（条数 + 字数）', () => {
    const now = at(2026, 2, 10);
    const notes = [note('a', at(2025, 12, 5), '一二'), note('b', at(2026, 2, 1), '三四五六')];
    const series = monthlySeries(notes, now, 12);
    expect(series).toHaveLength(12);
    expect(series[0]?.key).toBe('2025-03');
    expect(series[11]?.key).toBe('2026-02');
    expect(series[9]).toMatchObject({ key: '2025-12', label: '12月', count: 1, chars: 2 });
    expect(series[11]).toMatchObject({ key: '2026-02', label: '2月', count: 1, chars: 4 });
    expect(series[0]).toMatchObject({ key: '2025-03', count: 0, chars: 0 });
  });

  it('日期键按本地日历平移（跨月与闰年）；月份键跨年平移', () => {
    expect(shiftDateKey('2026-03-01', -1)).toBe('2026-02-28');
    expect(shiftDateKey('2024-02-28', 1)).toBe('2024-02-29');
    expect(shiftDateKey('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftMonthKey('2026-01', -1)).toBe('2025-12');
    expect(shiftMonthKey('2026-12', 1)).toBe('2027-01');
    expect(shiftMonthKey('2026-03', -13)).toBe('2025-02');
  });
});

describe('记录节律与字数分布（M21-01）', () => {
  it('时段分布按本地小时计数，星期分布以周一为第 0 桶', () => {
    const notes = [
      note('a', at(2026, 12, 21, 9, 0)), // 周一 9 点
      note('b', at(2026, 12, 21, 21, 30)), // 周一 21 点
      note('c', at(2026, 12, 22, 9, 15)), // 周二 9 点
      note('d', at(2026, 12, 27, 23, 0)), // 周日 23 点
      note('x', at(2026, 12, 21, 9), '删', { deletedAt: NOW }),
    ];
    const hours = hourSeries(notes);
    expect(hours).toHaveLength(24);
    expect(hours[9]).toBe(2);
    expect(hours[21]).toBe(1);
    expect(hours[23]).toBe(1);
    expect(hours.reduce((s, n) => s + n, 0)).toBe(4);

    const weekdays = weekdaySeries(notes);
    expect(weekdays).toEqual([2, 1, 0, 0, 0, 0, 1]);
  });

  it('一周 × 24 小时矩阵：行以周一为第 0 行，列按本地小时，排除已删除', () => {
    const notes = [
      note('a', at(2026, 12, 21, 9)), // 周一 9 点
      note('b', at(2026, 12, 27, 23)), // 周日 23 点
      note('c', at(2026, 12, 21, 9)), // 周一 9 点
      note('x', at(2026, 12, 21, 9), '删', { deletedAt: NOW }),
    ];
    const grid = weekHourMatrix(notes);
    expect(grid).toHaveLength(7);
    expect(grid.every((row) => row.length === 24)).toBe(true);
    expect(grid[0]?.[9]).toBe(2);
    expect(grid[6]?.[23]).toBe(1);
    expect(grid.flat().reduce((sum, n) => sum + n, 0)).toBe(3);
  });

  it('峰值下标取首个最大值；全 0 返回 -1', () => {
    expect(peakIndex([0, 2, 3, 3, 1])).toBe(2);
    expect(peakIndex([0, 0, 0])).toBe(-1);
    expect(peakIndex([])).toBe(-1);
  });

  it('字数分布按 50/150/300/600 边界分桶（含边界值归属）', () => {
    const n = (id: string, chars: number) => note(id, at(2026, 12, 21), '字'.repeat(chars));
    const notes = [
      n('a', 10),
      n('b', 50),
      note('c', at(2026, 12, 21), ''), // 0 字归入 50 字内
      n('d', 51),
      n('e', 150),
      n('f', 151),
      n('g', 300),
      n('h', 301),
      n('i', 600),
      n('j', 601),
      note('x', at(2026, 12, 21), '字'.repeat(10), { deletedAt: NOW }),
    ];
    expect(lengthSeries(notes)).toEqual([
      { key: 'le50', count: 3 },
      { key: 'le150', count: 2 },
      { key: 'le300', count: 2 },
      { key: 'le600', count: 2 },
      { key: 'gt600', count: 1 },
    ]);
  });
});