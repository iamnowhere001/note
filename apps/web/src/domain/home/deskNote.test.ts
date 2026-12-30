import { describe, expect, it } from 'vitest';
import { deskHash, deskNoteExcerpt, deskNotePool, pickDeskNote } from './deskNote.ts';

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime();
const note = (id: string, createdAt: number, deletedAt: number | null = null) => ({ id, createdAt, deletedAt });

describe('桌边旧笺选卡（M173-05 / 提案 B）', () => {
  const DATE = '2026-12-30';

  it('顺序：那年今日 → 30 天前的今天 → 至少 7 天前的旧卡（按 日期|id 哈希升序）', () => {
    const notes = [
      note('old-a', at(2026, 12, 20, 9)),
      note('month-ago', at(2026, 11, 30, 15)),
      note('last-year-b', at(2025, 12, 30, 8)),
      note('old-b', at(2026, 12, 1, 10)),
      note('last-year-a', at(2025, 12, 30, 20)),
      note('two-years', at(2024, 12, 30, 10)),
      note('old-c', at(2026, 12, 22, 10)),
    ];
    const pool = deskNotePool(notes, DATE);
    expect(pool.slice(0, 4)).toEqual([
      { id: 'last-year-a', source: 'onthisday' },
      { id: 'last-year-b', source: 'onthisday' },
      { id: 'two-years', source: 'onthisday' },
      { id: 'month-ago', source: 'monthAgo' },
    ]);
    const old = pool.slice(4);
    expect(old.map((p) => p.id).sort()).toEqual(['old-a', 'old-b', 'old-c']);
    expect(old.every((p) => p.source === 'old')).toBe(true);
    const ranks = old.map((p) => deskHash(`${DATE}|${p.id}`));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    // 同一天同一张顺序稳定
    expect(deskNotePool(notes, DATE).map((p) => p.id)).toEqual(pool.map((p) => p.id));
  });

  it('今天与不足 7 天的新笔记、已删除笔记都不进池；正好 7 天前算旧卡', () => {
    const notes = [
      note('today', at(2026, 12, 30, 8)),
      note('three-days', at(2026, 12, 27, 8)),
      note('six-days', at(2026, 12, 24, 0)),
      note('seven-days', at(2026, 12, 23, 0)),
      note('deleted-old', at(2026, 10, 1, 8), at(2026, 12, 1, 8)),
      note('future', at(2027, 1, 2, 8)),
    ];
    expect(deskNotePool(notes, DATE)).toEqual([{ id: 'seven-days', source: 'old' }]);
    expect(deskNotePool([note('today', at(2026, 12, 30, 8))], DATE)).toEqual([]);
  });

  it('30 天前的今天跨月 / 跨年按本地日历算', () => {
    // 2026-03-01 往回 30 天 = 2026-01-30
    const spring = deskNotePool([note('jan-30', at(2026, 1, 30, 9)), note('jan-31', at(2026, 1, 31, 9))], '2026-03-01');
    expect(spring[0]).toEqual({ id: 'jan-30', source: 'monthAgo' });
    expect(spring[1]).toEqual({ id: 'jan-31', source: 'old' });
    // 2027-01-05 往回 30 天 = 2026-12-06
    const newYear = deskNotePool([note('dec-06', at(2026, 12, 6, 9))], '2027-01-05');
    expect(newYear).toEqual([{ id: 'dec-06', source: 'monthAgo' }]);
  });

  it('换一张按当天盐值在池里循环；池空返回 null', () => {
    const pool = [
      { id: 'a', source: 'old' as const },
      { id: 'b', source: 'old' as const },
      { id: 'c', source: 'old' as const },
    ];
    expect(pickDeskNote(pool, 0)?.id).toBe('a');
    expect(pickDeskNote(pool, 1)?.id).toBe('b');
    expect(pickDeskNote(pool, 2)?.id).toBe('c');
    expect(pickDeskNote(pool, 3)?.id).toBe('a');
    expect(pickDeskNote(pool, -1)?.id).toBe('c');
    expect(pickDeskNote([], 0)).toBeNull();
  });

  it('摘要去掉标签与富文本标记、压成一行，超长截断加省略号', () => {
    expect(deskNoteExcerpt('#读书 今天读完了 **卡片笔记**，记下来只是开始。')).toBe(
      '今天读完了 卡片笔记，记下来只是开始。',
    );
    expect(deskNoteExcerpt('第一行\n\n第二行  同一个  空格')).toBe('第一行 第二行 同一个 空格');
    const long = '字'.repeat(150);
    const clipped = deskNoteExcerpt(long, 20);
    expect(clipped).toBe(`${'字'.repeat(20)}…`);
  });
});
