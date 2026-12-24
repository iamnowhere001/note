import { describe, expect, it } from 'vitest';
import type { NoteView } from '../notes/view.ts';
import {
  adjacentActiveWeek,
  buildWeeklyReview,
  formatWeekLabel,
  selectWeeklyPicks,
  shiftWeekKey,
  weekKeyFromDate,
  weekRange,
  weekRangeByKey,
  weekSlip,
  weeklyDayBar,
  weeklyElapsedDays,
  weeklyPickHash,
  weeklyWeekOptions,
  weeksAgoFromCurrent,
} from './weekly.ts';

// 本地时间 2026-12-17 周四 10:00（所在周为 12-14 周一至 12-20 周日）
const NOW = new Date(2026, 11, 17, 10, 0, 0).getTime();

function note(id: string, createdAt: number, over: Partial<NoteView> = {}): NoteView {
  return {
    id,
    content: '',
    createdAt,
    pinned: false,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: [],
    ...over,
  };
}

describe('周范围与标签', () => {
  it('按本地自然周（周一起）计算起止，周一 00:00 归本周、周日 23:59 仍在本周', () => {
    const monday = new Date(2026, 11, 14, 0, 0, 0).getTime();
    const nextMonday = new Date(2026, 11, 21, 0, 0, 0).getTime();
    const range = weekRange(NOW);
    expect(range).toEqual({ key: '2026-12-14', start: monday, end: nextMonday });
    expect(weekRange(monday).key).toBe('2026-12-14');
    expect(weekRange(new Date(2026, 11, 20, 23, 59, 59).getTime()).key).toBe('2026-12-14');
    expect(weekRange(new Date(2026, 11, 21, 0, 0, 0).getTime()).key).toBe('2026-12-21');
    // 周日 2026-12-20 属于 12-14 这一周
    expect(weekRange(new Date(2026, 11, 20, 12, 0, 0).getTime()).key).toBe('2026-12-14');
  });

  it('跨年周与跨月周标签补年份/月份', () => {
    const crossYear = weekRange(new Date(2026, 11, 31, 9, 0, 0).getTime());
    expect(crossYear.key).toBe('2026-12-28');
    expect(formatWeekLabel(crossYear.start)).toBe('2026年12月28日 – 2027年1月3日');
    const normal = weekRange(NOW);
    expect(formatWeekLabel(normal.start)).toBe('12月14日 – 12月20日');
  });
});

describe('每周回顾聚合', () => {
  it('只统计本周未删除笔记；7 天热力片段与活跃天数按本地日期聚合', () => {
    const notes = [
      note('mon', new Date(2026, 11, 14, 9, 0).getTime(), { content: '周一 #读书' }),
      note('thu1', new Date(2026, 11, 17, 8, 0).getTime(), { content: '周四 #读书 #工作' }),
      note('thu2', new Date(2026, 11, 17, 9, 0).getTime(), { content: '周四二 #读书' }),
      note('sun', new Date(2026, 11, 20, 23, 59).getTime(), { content: '周日 #生活' }),
      note('prev', new Date(2026, 11, 13, 23, 59).getTime(), { content: '上周' }),
      note('next', new Date(2026, 11, 21, 0, 0).getTime(), { content: '下周' }),
      note('deleted', new Date(2026, 11, 16, 12, 0).getTime(), { content: '已删除', deletedAt: NOW }),
    ];
    const review = buildWeeklyReview(notes, NOW, 'me@example.com');
    expect(review.noteCount).toBe(4);
    expect(review.activeDays).toBe(3);
    expect(review.days.map((d) => `${d.date}:${d.count}:${d.level}`)).toEqual([
      '2026-12-14:1:1',
      '2026-12-15:0:0',
      '2026-12-16:0:0',
      '2026-12-17:2:1',
      '2026-12-18:0:0',
      '2026-12-19:0:0',
      '2026-12-20:1:1',
    ]);
    expect(review.notes.map((n) => n.id)).toEqual(['sun', 'thu2', 'thu1', 'mon']);
    expect(review.tags).toEqual([
      { key: '读书', name: '读书', count: 3 },
      { key: '工作', name: '工作', count: 1 },
      { key: '生活', name: '生活', count: 1 },
    ]);
  });

  it('空周返回零计数、空标签与空选卡', () => {
    const review = buildWeeklyReview([note('old', new Date(2026, 10, 1).getTime())], NOW, 'me');
    expect(review.noteCount).toBe(0);
    expect(review.activeDays).toBe(0);
    expect(review.tags).toEqual([]);
    expect(review.picks).toEqual([]);
    expect(review.days).toHaveLength(7);
  });

  it('抽 3 条重读：确定性、与输入顺序无关、只取本周笔记、不足 3 条时全取', () => {
    const weekNotes = Array.from({ length: 12 }, (_, i) =>
      note(`n${i}`, new Date(2026, 11, 14 + (i % 7), 8, i).getTime()),
    );
    const outside = note('out', new Date(2026, 10, 10, 8, 0).getTime());
    const a = selectWeeklyPicks(weekNotes, 'me', '2026-12-14');
    const b = selectWeeklyPicks([...weekNotes].reverse(), 'me', '2026-12-14');
    expect(a).toHaveLength(3);
    expect(a.map((n) => n.id)).toEqual(b.map((n) => n.id));
    expect(a.every((n) => weekNotes.includes(n))).toBe(true);
    expect(a.map((n) => n.id)).not.toContain(outside.id);
    expect(a.map((n) => n.id)).toEqual(buildWeeklyReview([...weekNotes, outside], NOW, 'me').picks.map((n) => n.id));
    expect(selectWeeklyPicks(weekNotes.slice(0, 2), 'me', '2026-12-14')).toHaveLength(2);
    expect(selectWeeklyPicks([], 'me', '2026-12-14')).toEqual([]);
    // 不同用户/不同周得到不同抽取；哈希为固定 16 位十六进制
    expect(weeklyPickHash('n0', 'me', '2026-12-14')).toMatch(/^[0-9a-f]{16}$/);
    expect(selectWeeklyPicks(weekNotes, 'other', '2026-12-14').map((n) => n.id)).not.toEqual(a.map((n) => n.id));
    expect(selectWeeklyPicks(weekNotes, 'me', '2026-12-21').map((n) => n.id)).not.toEqual(a.map((n) => n.id));
  });

  it('周重读覆盖优先：最近三周回顾过的让位给很久没重读或从未回顾的，组内仍确定', () => {
    const weekNotes = Array.from({ length: 6 }, (_, i) =>
      note(`n${i}`, new Date(2026, 11, 14 + (i % 7), 8, i).getTime()),
    );
    const base = selectWeeklyPicks(weekNotes, 'me', '2026-12-14');
    // 把旧规则抽中的三张都标成最近三周内回顾过（本周周一 2026-12-14，边界为 2026-11-23）
    const reviewed: Record<string, string[]> = {};
    for (const n of base) reviewed[n.id] = ['2026-12-15'];
    const covered = selectWeeklyPicks(weekNotes, 'me', '2026-12-14', 3, reviewed);
    expect(covered).toHaveLength(3);
    expect(covered.map((n) => n.id)).not.toEqual(base.map((n) => n.id));
    expect(covered.some((n) => base.includes(n))).toBe(false);
    // 与输入顺序无关
    expect(selectWeeklyPicks([...weekNotes].reverse(), 'me', '2026-12-14', 3, reviewed).map((n) => n.id)).toEqual(
      covered.map((n) => n.id),
    );
    // 三周以前（早于边界）回顾过的不再算近期，仍可优先入选
    const longAgo: Record<string, string[]> = {};
    for (const n of weekNotes) longAgo[n.id] = ['2026-11-01'];
    expect(selectWeeklyPicks(weekNotes, 'me', '2026-12-14', 3, longAgo).map((n) => n.id)).toEqual(base.map((n) => n.id));
    // 全部都是近期回顾过：退回到纯哈希顺序，长度不变
    const allRecent: Record<string, string[]> = {};
    for (const n of weekNotes) allRecent[n.id] = ['2026-12-20'];
    expect(selectWeeklyPicks(weekNotes, 'me', '2026-12-14', 3, allRecent).map((n) => n.id)).toEqual(base.map((n) => n.id));
    // 缺省 reviewed 与旧版一致
    expect(selectWeeklyPicks(weekNotes, 'me', '2026-12-14', 3, undefined).map((n) => n.id)).toEqual(base.map((n) => n.id));
  });
});

describe('跨周回看与选周（M22-01）', () => {
  it('日期键归一化到所在自然周的周一；非法日期返回 null', () => {
    expect(weekKeyFromDate('2026-12-17')).toBe('2026-12-14');
    expect(weekKeyFromDate('2026-12-14')).toBe('2026-12-14');
    expect(weekKeyFromDate('2026-12-20')).toBe('2026-12-14');
    expect(weekKeyFromDate('2026-02-30')).toBeNull();
    expect(weekKeyFromDate('2026-2-3')).toBeNull();
    expect(weekKeyFromDate('today')).toBeNull();
    expect(weekRangeByKey('2026-12-17')).toEqual(weekRange(NOW));
    expect(weekRangeByKey('bad')).toBeNull();
  });

  it('周偏移与前后移动：跨年与跨月仍按本地自然周推进', () => {
    expect(weeksAgoFromCurrent('2026-12-14', NOW)).toBe(0);
    expect(weeksAgoFromCurrent('2026-12-07', NOW)).toBe(1);
    expect(weeksAgoFromCurrent('2026-11-30', NOW)).toBe(2);
    expect(weeksAgoFromCurrent('2026-12-21', NOW)).toBe(-1);
    expect(shiftWeekKey('2026-12-14', -1)).toBe('2026-12-07');
    expect(shiftWeekKey('2026-12-28', 1)).toBe('2027-01-04');
    expect(shiftWeekKey('2026-01-05', -1)).toBe('2025-12-29');
    expect(shiftWeekKey('bad', 1)).toBe('bad');
  });

  it('指定过去周聚合：只统计该周；未来周与非法周回落本周', () => {
    const notes = [
      note('prev1', new Date(2026, 11, 10, 9, 0).getTime(), { content: '上周一 #读书 读了一会儿' }),
      note('prev2', new Date(2026, 11, 11, 9, 0).getTime(), { content: '上周二 #工作 复盘' }),
      note('cur1', new Date(2026, 11, 17, 9, 0).getTime(), { content: '本周 #生活' }),
    ];
    const prev = buildWeeklyReview(notes, NOW, 'me', '2026-12-07');
    expect(prev.range.key).toBe('2026-12-07');
    expect(prev.noteCount).toBe(2);
    expect(prev.activeDays).toBe(2);
    expect(prev.tags.map((t) => t.name)).toEqual(['读书', '工作']);
    expect(prev.previousNoteCount).toBe(0);
    expect(prev.peakDay).toEqual({ date: '2026-12-10', count: 1 });
    expect(prev.picks).toHaveLength(2);
    // 指定周四日期也归一化到同一周
    expect(buildWeeklyReview(notes, NOW, 'me', '2026-12-10').range.key).toBe('2026-12-07');
    // 本周看到上周对照
    const cur = buildWeeklyReview(notes, NOW, 'me');
    expect(cur.previousNoteCount).toBe(2);
    // 未来周与非法周回落本周
    expect(buildWeeklyReview(notes, NOW, 'me', '2026-12-28').range.key).toBe('2026-12-14');
    expect(buildWeeklyReview(notes, NOW, 'me', 'bad').range.key).toBe('2026-12-14');
  });

  it('统计补充：字数和、平均每条、峰值日、去重后的标签总数', () => {
    const notes = [
      note('a', new Date(2026, 11, 14, 9, 0).getTime(), { content: '#读书 #读书/认知 #a #b #c #d #e 一二三四' }),
      note('b', new Date(2026, 11, 15, 9, 0).getTime(), { content: '#读书 #读书/认知 五六七八' }),
      note('c', new Date(2026, 11, 15, 10, 0).getTime(), { content: '#生活 九十' }),
    ];
    const review = buildWeeklyReview(notes, NOW, 'me');
    expect(review.totalChars).toBeGreaterThan(0);
    expect(review.avgChars).toBe(Math.round(review.totalChars / 3));
    expect(review.peakDay).toEqual({ date: '2026-12-15', count: 2 });
    // 展示只留 5 个，但 tagTotal 是去重总数 8
    expect(review.tags).toHaveLength(5);
    expect(review.tagTotal).toBe(8);
  });

  it('选周列表倒序列出有记录的周与本周（含 0 条的本周），不含未来周与已删笔记', () => {
    const notes = [
      note('old', new Date(2026, 10, 3, 9, 0).getTime()), // 11-02 周
      note('prev', new Date(2026, 11, 8, 9, 0).getTime()), // 12-07 周
      note('prev2', new Date(2026, 11, 10, 9, 0).getTime()),
      note('deleted', new Date(2026, 10, 4, 9, 0).getTime(), { deletedAt: NOW }),
      note('future', new Date(2026, 11, 28, 9, 0).getTime()), // 未来周，不列入
    ];
    const options = weeklyWeekOptions(notes, NOW);
    expect(options.map((o) => `${o.key}:${o.noteCount}`)).toEqual([
      '2026-12-14:0',
      '2026-12-07:2',
      '2026-11-02:1',
    ]);
    expect(options[0]?.range).toEqual(weekRange(NOW));
    expect(adjacentActiveWeek(options, '2026-12-14', -1)).toBe('2026-12-07');
    expect(adjacentActiveWeek(options, '2026-12-14', 1)).toBeNull();
    expect(adjacentActiveWeek(options, '2026-12-07', -1)).toBe('2026-11-02');
    expect(adjacentActiveWeek(options, '2026-12-07', 1)).toBeNull();
    expect(adjacentActiveWeek(options, '2026-11-02', -1)).toBeNull();
  });
});

describe('周记扉页的派生展示量', () => {
  it('周签：同月只给起始月与两日，跨月/跨年周标记 crossMonth', () => {
    expect(weekSlip(weekRange(NOW))).toEqual({ month: 12, startDay: 14, endMonth: 12, endDay: 20, crossMonth: false });
    const crossMonth = weekRange(new Date(2026, 11, 31, 9, 0).getTime());
    expect(weekSlip(crossMonth)).toEqual({ month: 12, startDay: 28, endMonth: 1, endDay: 3, crossMonth: true });
    const crossYearOnly = weekRange(new Date(2025, 11, 31, 9, 0).getTime());
    expect(weekSlip(crossYearOnly).crossMonth).toBe(true);
  });

  it('节律柱高：以最大值为 100%，非零至少 12%，0 条为 0', () => {
    expect(weeklyDayBar(0, 17)).toBe(0);
    expect(weeklyDayBar(17, 17)).toBe(100);
    expect(weeklyDayBar(8, 17)).toBe(47);
    expect(weeklyDayBar(1, 17)).toBe(12);
    expect(weeklyDayBar(5, 0)).toBe(0);
  });

  it('已过去的自然日数：本周截止到今天，过去周恒为 7', () => {
    const range = weekRange(NOW);
    expect(weeklyElapsedDays(range, NOW)).toBe(4); // 周一至周四
    expect(weeklyElapsedDays(range, new Date(2026, 11, 14, 0, 0).getTime())).toBe(1);
    expect(weeklyElapsedDays(range, new Date(2026, 11, 20, 23, 0).getTime())).toBe(7);
    const past = weekRangeByKey('2026-12-07')!;
    expect(weeklyElapsedDays(past, NOW)).toBe(7);
  });
});
