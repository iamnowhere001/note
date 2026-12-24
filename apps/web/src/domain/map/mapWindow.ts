/** 认知地图的时间窗切片（R7）：只筛笔记子集，布局仍由同一套确定性算法重排。 */
import type { NoteView } from '../notes/view.ts';

export type MapWindow = 'all' | 'd90' | 'year';
export const MAP_WINDOWS: readonly MapWindow[] = ['all', 'd90', 'year'] as const;
const DAY_MS = 24 * 60 * 60 * 1000;

export function parseMapWindow(raw: string | null): MapWindow {
  return raw === 'd90' || raw === 'year' ? raw : 'all';
}

/** 时间窗下界（含）：近 90 天按 90×24h；今年按本地 1 月 1 日 00:00；'all' 返回 null */
export function mapWindowStart(win: MapWindow, now: number): number | null {
  if (win === 'd90') return now - 90 * DAY_MS;
  if (win === 'year') return new Date(new Date(now).getFullYear(), 0, 1).getTime();
  return null;
}

/** 只保留 createdAt 落在时间窗内的笔记（未删除由上游负责；窗口外返回原数组） */
export function filterNotesByWindow<T extends Pick<NoteView, 'createdAt'>>(notes: readonly T[], win: MapWindow, now: number): readonly T[] {
  const start = mapWindowStart(win, now);
  if (start === null) return notes;
  return notes.filter((note) => note.createdAt >= start);
}