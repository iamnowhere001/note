/**
 * 纯视图计算稳定出口（无 DOM 依赖，全部可单测；M101-04 起按职责拆为同层子模块，本文件只保留分组统计与再导出）：
 * - `viewBase.ts`：NoteView / DayFolio / DayGroup、列表基础与日期时间格式化；
 * - `viewText.ts`：正文字数、标签解析缓存与展示标签剥离；
 * - `viewTags.ts`：标签计数、多级标签树与按标签 / 日期筛选；
 * - `viewSearch.ts`：查询解析与本地搜索回退。
 */
import { activeNotes, dateKey, dayFolioOf, dayLabel, sortByCreatedDesc, type DayGroup, type NoteView } from './viewBase.ts';
import { noteCharCount } from './viewText.ts';
import { filterByTag } from './viewTags.ts';

export type { NoteView, DayFolio, DayGroup } from './viewBase.ts';
export {
  activeNotes,
  sortByCreatedDesc,
  startOfLocalDay,
  dateKey,
  formatTime,
  formatMonthDayTime,
  formatFullDate,
  formatCardTime,
  formatCardTimeCompact,
  formatDateTimeSec,
  dayLabel,
  dayFolioOf,
} from './viewBase.ts';
export { noteCharCount, cachedParseTags, cachedUniqueTags, splitCardTags } from './viewText.ts';
export type { TagCount, TagNode } from './viewTags.ts';
export { tagCounts, buildTagTree, findTagNode, pinnedTagList, tagAncestors, filterByTag, notesOnDate, appendTagIfMissing } from './viewTags.ts';
export type { SearchHit } from './viewSearch.ts';
export { parseQuery, searchNotes, filterSearchConstraints } from './viewSearch.ts';

export function splitPinned<T extends NoteView>(notes: T[]): { pinned: T[]; timeline: T[] } {
  const active = activeNotes(notes);
  return {
    pinned: sortByCreatedDesc(active.filter((n) => n.pinned)),
    timeline: sortByCreatedDesc(active.filter((n) => !n.pinned)),
  };
}

export function groupByDay<T extends NoteView>(notes: T[], now: number, presetSorted = false): DayGroup<T>[] {
  const sorted = presetSorted ? notes : sortByCreatedDesc(notes);
  const groups: DayGroup<T>[] = [];
  for (const note of sorted) {
    const key = dateKey(note.createdAt);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.notes.push(note);
    else groups.push({ key, label: dayLabel(note.createdAt, now), folio: dayFolioOf(note.createdAt, now), notes: [note] });
  }
  return groups;
}

export function computeStats(notes: NoteView[]): { total: number; chars: number; days: number } {
  const active = activeNotes(notes);
  let chars = 0;
  const days = new Set<string>();
  for (const n of active) {
    chars += noteCharCount(n.content);
    days.add(dateKey(n.createdAt));
  }
  return { total: active.length, chars, days: days.size };
}

/** 侧栏字数展示：不足 1 万直接显示字数，避免出现「0.0 万字」 */
export function sideCharStat(chars: number): { value: string; unit: 'chars' | 'wan' } {
  return chars >= 10000 ? { value: (chars / 10000).toFixed(1), unit: 'wan' } : { value: String(chars), unit: 'chars' };
}

export interface MonthBucket {
  key: string;
  label: string;
  count: number;
}

export function monthly(notes: NoteView[], now: number, months = 12): MonthBucket[] {
  const counts = new Map<string, number>();
  for (const n of activeNotes(notes)) {
    const d = new Date(n.createdAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const out: MonthBucket[] = [];
  const base = new Date(now);
  base.setDate(1);
  for (let i = months - 1; i >= 0; i -= 1) {
    const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    out.push({ key, label: `${d.getMonth() + 1}月`, count: counts.get(key) ?? 0 });
  }
  return out;
}

/** 每日回顾范围过滤（标签） */
export function filterReviewScope<T extends NoteView>(notes: T[], scopeTag: string | null): T[] {
  return scopeTag ? filterByTag(notes, scopeTag) : activeNotes(notes);
}

/** 从候选里随机取一条，尽量避开最近展示过的 20 条 */
export function pickRandom<T extends { id: string }>(items: T[], recent: string[], rnd: () => number = Math.random): T | null {
  if (items.length === 0) return null;
  const recentSet = new Set(recent.slice(-20));
  const fresh = items.filter((x) => !recentSet.has(x.id));
  const pool = fresh.length > 0 ? fresh : items;
  return pool[Math.floor(rnd() * pool.length)] ?? pool[0] ?? null;
}

export interface DataSummaryCounts {
  notes: number;
  trashed: number;
  attachments: number;
}

/** 设置 · 导入导出 / 缓存页的本机数据概况：未删除笔记、回收站笔记与引用的图片数 */
export function dataSummaryOf(notes: NoteView[]): DataSummaryCounts {
  let active = 0;
  let trashed = 0;
  let attachments = 0;
  for (const n of notes) {
    if (n.deletedAt === null) active += 1;
    else trashed += 1;
    attachments += n.attachmentIds.length;
  }
  return { notes: active, trashed, attachments };
}