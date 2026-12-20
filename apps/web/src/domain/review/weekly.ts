/** 每周回顾（M6-05）：确定性周报纯函数（本地自然周，周一起）。无 AI、无连续天数惩罚。 */
import { parseTags } from '@note/core';
import { heatLevel, type HeatCell } from '../notes/heat.ts';
import { activeNotes, dateKey, startOfLocalDay, type NoteView } from '../notes/view.ts';

export const WEEKLY_PICK_COUNT = 3;
export const WEEKLY_TAG_LIMIT = 5;

export interface WeekRange {
  /** 周一本地日期 YYYY-MM-DD，作为该周的稳定键 */
  key: string;
  /** 周一 00:00（含） */
  start: number;
  /** 下周一 00:00（不含） */
  end: number;
}

export interface WeeklyTagCount {
  key: string;
  name: string;
  count: number;
}

export interface WeeklyReview<T extends NoteView> {
  range: WeekRange;
  /** 周一至周日 7 天热力片段（未来日期为 0 档） */
  days: HeatCell[];
  /** 本周写下的未删除卡片（按创建时间倒序） */
  notes: T[];
  noteCount: number;
  activeDays: number;
  /** 本周活跃标签（按出现次数倒序，最多 5 个） */
  tags: WeeklyTagCount[];
  /** 确定性抽取的 3 张重读卡片（不足 3 张时取全部） */
  picks: T[];
}

const FNV_OFFSET_64 = 0xcbf29ce484222325n;
const FNV_PRIME_64 = 0x100000001b3n;
const U64_MASK = 0xffffffffffffffffn;

function fnv1a64(input: string): bigint {
  let hash = FNV_OFFSET_64;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    hash ^= BigInt(code & 0xff);
    hash = (hash * FNV_PRIME_64) & U64_MASK;
    hash ^= BigInt(code >> 8);
    hash = (hash * FNV_PRIME_64) & U64_MASK;
  }
  return hash;
}

/** 周内某天的本地零点：按本地日历逐日相加，避免夏令时偏移 */
function addLocalDays(ts: number, days: number): number {
  const d = new Date(ts);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

/** 本地自然周的周一零点（周一 = 0 … 周日 = 6） */
export function weekStart(ts: number): number {
  const midnight = startOfLocalDay(ts);
  const dow = (new Date(midnight).getDay() + 6) % 7;
  return addLocalDays(midnight, -dow);
}

export function weekRange(ts: number): WeekRange {
  const start = weekStart(ts);
  return { key: dateKey(start), start, end: addLocalDays(start, 7) };
}

/** 周标签：同年 M月D日 – M月D日；跨年补年份 */
export function formatWeekLabel(start: number): string {
  const s = new Date(start);
  const e = new Date(addLocalDays(start, 6));
  const left = `${s.getMonth() + 1}月${s.getDate()}日`;
  const right = `${e.getMonth() + 1}月${e.getDate()}日`;
  return s.getFullYear() === e.getFullYear()
    ? `${left} – ${right}`
    : `${s.getFullYear()}年${left} – ${e.getFullYear()}年${right}`;
}

/** 周报选卡哈希：`noteId:userId:week:weekKey`，跨设备确定 */
export function weeklyPickHash(noteId: string, userId: string, weekKey: string): string {
  return fnv1a64(`${noteId}:${userId}:week:${weekKey}`).toString(16).padStart(16, '0');
}

/** 从本周卡片里确定性抽 N 张重读（与输入顺序无关；展示按创建时间倒序） */
export function selectWeeklyPicks<T extends NoteView>(
  notes: T[],
  userId: string,
  weekKey: string,
  count = WEEKLY_PICK_COUNT,
): T[] {
  const scored = notes.map((note) => ({ note, score: fnv1a64(`${note.id}:${userId}:week:${weekKey}`) }));
  scored.sort((a, b) => {
    if (a.score !== b.score) return a.score < b.score ? -1 : 1;
    return a.note.createdAt - b.note.createdAt || a.note.id.localeCompare(b.note.id);
  });
  const picked = scored.slice(0, Math.max(0, Math.trunc(count))).map((s) => s.note);
  return picked.sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? -1 : 1));
}

export function buildWeeklyReview<T extends NoteView>(notes: T[], now: number, userId: string): WeeklyReview<T> {
  const range = weekRange(now);
  const inWeek = activeNotes(notes).filter((n) => n.createdAt >= range.start && n.createdAt < range.end);

  const dayCounts = new Map<string, number>();
  for (const n of inWeek) {
    const key = dateKey(n.createdAt);
    dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
  }
  const days: HeatCell[] = [];
  for (let i = 0; i < 7; i += 1) {
    const date = dateKey(addLocalDays(range.start, i));
    const count = dayCounts.get(date) ?? 0;
    days.push({ date, count, level: heatLevel(count) });
  }

  const tagMap = new Map<string, WeeklyTagCount>();
  for (const n of inWeek) {
    const seen = new Set<string>();
    for (const t of parseTags(n.content)) {
      if (seen.has(t.key)) continue;
      seen.add(t.key);
      const cur = tagMap.get(t.key);
      if (cur) cur.count += 1;
      else tagMap.set(t.key, { key: t.key, name: t.name, count: 1 });
    }
  }
  const tags = [...tagMap.values()]
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'))
    .slice(0, WEEKLY_TAG_LIMIT);

  const sorted = [...inWeek].sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? -1 : 1));
  const picks = selectWeeklyPicks(inWeek, userId, range.key);

  return {
    range,
    days,
    notes: sorted,
    noteCount: inWeek.length,
    activeDays: days.filter((c) => c.count > 0).length,
    tags,
    picks,
  };
}
