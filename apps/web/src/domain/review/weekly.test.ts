import { describe, expect, it } from 'vitest';
import type { NoteView } from '../notes/view.ts';
import {
  buildWeeklyReview,
  formatWeekLabel,
  selectWeeklyPicks,
  weekRange,
  weeklyPickHash,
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
  it('只统计本周未删除卡片；7 天热力片段与活跃天数按本地日期聚合', () => {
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

  it('抽 3 张重读：确定性、与输入顺序无关、只取本周卡片、不足 3 张时全取', () => {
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
});
