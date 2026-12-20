import { describe, expect, it } from 'vitest';
import { onThisDayCount, onThisDayGroups } from './onThisDay.ts';
import type { NoteView } from './view.ts';

function note(id: string, createdAt: number, over: Partial<NoteView> = {}): NoteView {
  return { id, content: id, createdAt, pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [], ...over };
}

describe('那年今日（M6-07）', () => {
  const now = new Date(2026, 11, 20, 10, 0, 0).getTime();

  it('只取往年同月同日；按年份从近到远分组；排除今天、其他日期与已删除卡片', () => {
    const notes = [
      note('y2025-a', new Date(2025, 11, 20, 9, 0, 0).getTime()),
      note('y2024-a', new Date(2024, 11, 20, 8, 0, 0).getTime()),
      note('y2025-b', new Date(2025, 11, 20, 18, 0, 0).getTime()),
      note('today', new Date(2026, 11, 20, 8, 0, 0).getTime()),
      note('other-day', new Date(2025, 11, 19, 8, 0, 0).getTime()),
      note('deleted', new Date(2025, 11, 20, 8, 0, 0).getTime(), { deletedAt: now }),
    ];
    const groups = onThisDayGroups(notes, now);
    expect(groups.map((g) => g.year)).toEqual([2025, 2024]);
    expect(groups[0]!.label).toBe('2025年');
    expect(groups[0]!.notes.map((n) => n.id)).toEqual(['y2025-b', 'y2025-a']);
    expect(groups[1]!.notes.map((n) => n.id)).toEqual(['y2024-a']);
    expect(onThisDayCount(groups)).toBe(3);
  });

  it('没有往年同日卡片时返回空数组', () => {
    expect(onThisDayGroups([note('today', now)], now)).toEqual([]);
    expect(onThisDayCount([])).toBe(0);
  });
});
