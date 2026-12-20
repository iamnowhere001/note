/** 那年今日（M6-07）：往年同月同日写下的卡片，纯函数。 */
import { activeNotes, sortByCreatedDesc, type NoteView } from './view.ts';

export interface OnThisDayGroup<T extends NoteView = NoteView> {
  year: number;
  label: string;
  notes: T[];
}

/** 只取往年（年份 < 今年）且本地月/日相同的未删除卡片；按年份从近到远，组内按写入时间从新到旧 */
export function onThisDayGroups<T extends NoteView>(notes: T[], now: number): OnThisDayGroup<T>[] {
  const today = new Date(now);
  const month = today.getMonth();
  const day = today.getDate();
  const year = today.getFullYear();
  const buckets = new Map<number, T[]>();
  for (const n of activeNotes(notes)) {
    const d = new Date(n.createdAt);
    if (d.getFullYear() >= year || d.getMonth() !== month || d.getDate() !== day) continue;
    const y = d.getFullYear();
    const list = buckets.get(y);
    if (list) list.push(n);
    else buckets.set(y, [n]);
  }
  return [...buckets.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([y, list]) => ({ year: y, label: `${y}年`, notes: sortByCreatedDesc(list) }));
}

export function onThisDayCount(groups: readonly { notes: unknown[] }[]): number {
  return groups.reduce((sum, g) => sum + g.notes.length, 0);
}
