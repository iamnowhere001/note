import { describe, expect, it } from 'vitest';
import { filterNotesByWindow, mapWindowStart, parseMapWindow } from './mapWindow.ts';

const NOW = new Date(2026, 11, 24, 10, 0, 0).getTime();
const DAY = 24 * 60 * 60 * 1000;

describe('认知地图 · 时间窗', () => {
  it('下界：近 90 天为 90×24h 前，今年为本地 1 月 1 日零点，全部为 null', () => {
    expect(mapWindowStart('all', NOW)).toBeNull();
    expect(mapWindowStart('d90', NOW)).toBe(NOW - 90 * DAY);
    expect(mapWindowStart('year', NOW)).toBe(new Date(2026, 0, 1).getTime());
    expect(parseMapWindow('d90')).toBe('d90');
    expect(parseMapWindow('30d')).toBe('all');
    expect(parseMapWindow(null)).toBe('all');
  });

  it('筛选只留窗口内笔记；全部返回原数组引用', () => {
    const notes = [
      { id: 'new', createdAt: NOW - 1 * DAY },
      { id: 'mid', createdAt: new Date(2026, 5, 1).getTime() },
      { id: 'old', createdAt: new Date(2025, 11, 1).getTime() },
      { id: 'edge', createdAt: NOW - 90 * DAY },
    ];
    expect(filterNotesByWindow(notes, 'all', NOW)).toBe(notes);
    expect(filterNotesByWindow(notes, 'd90', NOW).map((n) => n.id)).toEqual(['new', 'edge']);
    expect(filterNotesByWindow(notes, 'year', NOW).map((n) => n.id)).toEqual(['new', 'mid', 'edge']);
  });
});