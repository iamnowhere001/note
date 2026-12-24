/** 每周回顾（M6-05 / M22-01）：确定性周报纯函数（本地自然周，周一起）。无 AI、无连续天数惩罚；支持回看任意过往周。 */
import { parseTags } from '@note/core';
import { heatLevel, type HeatCell } from '../notes/heat.ts';
import { activeNotes, dateKey, noteCharCount, startOfLocalDay, type NoteView } from '../notes/view.ts';

export const WEEKLY_PICK_COUNT = 3;
/** 覆盖优先窗口：最近 N 周内被回顾过的卡片让位给更久没重读的（ADR-0039 后续 / R4） */
export const WEEKLY_COVER_WEEKS = 3;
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

export interface WeeklyPeakDay {
  /** 本地日期 YYYY-MM-DD */
  date: string;
  count: number;
}

export interface WeeklyReview<T extends NoteView> {
  range: WeekRange;
  /** 周一至周日 7 天热力片段（未来日期为 0 档） */
  days: HeatCell[];
  /** 本周写下的未删除笔记（按创建时间倒序） */
  notes: T[];
  noteCount: number;
  /** 这一周写下笔记的正文字数合计（与侧栏字数口径一致） */
  totalChars: number;
  /** 平均每条字数（四舍五入）；无笔记为 0 */
  avgChars: number;
  activeDays: number;
  /** 写下笔记最多的一天（并列取最早）；无笔记为 null */
  peakDay: WeeklyPeakDay | null;
  /** 紧邻的上一自然周笔记数，用于温和对照 */
  previousNoteCount: number;
  /** 本周活跃标签（按出现次数倒序，最多 5 个） */
  tags: WeeklyTagCount[];
  /** 本周出现过的不同标签总数（不受 5 个展示上限影响） */
  tagTotal: number;
  /** 确定性抽取的 3 张重读笔记（不足 3 张时取全部） */
  picks: T[];
}

export interface WeekOption {
  /** 周一键 YYYY-MM-DD */
  key: string;
  range: WeekRange;
  noteCount: number;
}

const FNV_OFFSET_64 = 0xcbf29ce484222325n;
const FNV_PRIME_64 = 0x100000001b3n;
const U64_MASK = 0xffffffffffffffffn;
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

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

/** 合法本地日期键（YYYY-MM-DD，真实存在的日期）的零点；非法返回 null */
function parseLocalDateKey(date: string): number | null {
  if (!DATE_KEY_RE.test(date)) return null;
  const [y, m, d] = date.split('-').map(Number);
  if (y === undefined || m === undefined || d === undefined) return null;
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return dt.getTime();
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

/** 任意本地日期键 → 所在自然周的周一键；非法日期返回 null */
export function weekKeyFromDate(date: string): string | null {
  const ts = parseLocalDateKey(date);
  return ts === null ? null : dateKey(weekStart(ts));
}

/** 周一键 → 周范围；任意日期键都会归一化到该周周一，非法返回 null */
export function weekRangeByKey(key: string): WeekRange | null {
  const normalized = weekKeyFromDate(key);
  if (normalized === null) return null;
  const start = parseLocalDateKey(normalized);
  if (start === null) return null;
  return { key: normalized, start, end: addLocalDays(start, 7) };
}

/** 周键距今几周：0 = 本周，1 = 上周，2 = 两周前；未来的周为负数 */
export function weeksAgoFromCurrent(weekKey: string, now: number): number {
  const range = weekRangeByKey(weekKey);
  if (!range) return 0;
  return Math.round((weekRange(now).start - range.start) / (7 * 86_400_000));
}

/** 周签（日历撕页）：起始月/日与周日；跨月或跨年时尾注补月份 */
export interface WeekSlip {
  month: number;
  startDay: number;
  endMonth: number;
  endDay: number;
  crossMonth: boolean;
}

export function weekSlip(range: WeekRange): WeekSlip {
  const s = new Date(range.start);
  const e = new Date(addLocalDays(range.start, 6));
  const month = s.getMonth() + 1;
  const endMonth = e.getMonth() + 1;
  return {
    month,
    startDay: s.getDate(),
    endMonth,
    endDay: e.getDate(),
    crossMonth: month !== endMonth || s.getFullYear() !== e.getFullYear(),
  };
}

/** 周内节律柱高百分比：以周内单日最大张数为 100%，非零至少 12% 保证看得见；0 张为 0 */
export function weeklyDayBar(count: number, maxCount: number): number {
  if (count <= 0 || maxCount <= 0) return 0;
  return Math.max(12, Math.min(100, Math.round((count / maxCount) * 100)));
}

/** 这一周已经过去的自然日数（周一至今天，含今天）；过去周恒为 7 */
export function weeklyElapsedDays(range: WeekRange, now: number): number {
  const today = startOfLocalDay(now);
  let elapsed = 0;
  for (let i = 0; i < 7; i += 1) {
    if (addLocalDays(range.start, i) <= today) elapsed += 1;
  }
  return elapsed;
}

/** 在周键上前后移动 N 周（按本地日历相加，避免夏令时偏差） */
export function shiftWeekKey(weekKey: string, deltaWeeks: number): string {
  const range = weekRangeByKey(weekKey);
  if (!range) return weekKey;
  return dateKey(addLocalDays(range.start, deltaWeeks * 7));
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

/** 回顾日期映射（noteId → 本地日期升序），与每日回顾共用同一份本机已回顾记录 */
export type ReviewedDates = Readonly<Record<string, readonly string[]>>;

/** 覆盖边界日期键：该周周一往前 N 周；晚于等于它的「已回顾」视为近期回顾过 */
function coverCutoff(weekKey: string, weeks: number): string | null {
  const range = weekRangeByKey(weekKey);
  return range ? dateKey(addLocalDays(range.start, -weeks * 7)) : null;
}

/**
 * 从本周笔记里确定性抽 N 张重读（与输入顺序无关；展示按创建时间倒序）。
 * 传入 reviewed（本机已回顾日期）时覆盖优先：最近 WEEKLY_COVER_WEEKS 周内没被回顾过的先入选，
 * 够了就不用近期回顾过的；组内仍按周哈希确定。缺省 reviewed 时与旧版纯哈希完全一致。
 */
export function selectWeeklyPicks<T extends NoteView>(
  notes: T[],
  userId: string,
  weekKey: string,
  count = WEEKLY_PICK_COUNT,
  reviewed?: ReviewedDates,
): T[] {
  const cutoff = reviewed ? coverCutoff(weekKey, WEEKLY_COVER_WEEKS) : null;
  const scored = notes.map((note) => {
    const dates = reviewed?.[note.id];
    const last = dates && dates.length > 0 ? (dates[dates.length - 1] ?? null) : null;
    const recent = cutoff !== null && last !== null && last >= cutoff;
    return { note, recent, score: fnv1a64(`${note.id}:${userId}:week:${weekKey}`) };
  });
  scored.sort((a, b) => {
    if (a.recent !== b.recent) return a.recent ? 1 : -1;
    if (a.score !== b.score) return a.score < b.score ? -1 : 1;
    return a.note.createdAt - b.note.createdAt || a.note.id.localeCompare(b.note.id);
  });
  const picked = scored.slice(0, Math.max(0, Math.trunc(count))).map((s) => s.note);
  return picked.sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? -1 : 1));
}

/**
 * 聚合某一周的回顾数据。
 * weekKey 为空看本周；指定过去周时按该周聚合；非法或晚于本周的周键回落到本周。
 */
export function buildWeeklyReview<T extends NoteView>(
  notes: T[],
  now: number,
  userId: string,
  weekKey?: string | null,
  reviewed?: ReviewedDates,
): WeeklyReview<T> {
  const current = weekRange(now);
  const requested = weekKey ? weekRangeByKey(weekKey) : null;
  const range = requested && requested.key <= current.key ? requested : current;

  const active = activeNotes(notes);
  const inWeek = active.filter((n) => n.createdAt >= range.start && n.createdAt < range.end);
  const prevStart = addLocalDays(range.start, -7);
  const previousNoteCount = active.filter((n) => n.createdAt >= prevStart && n.createdAt < range.start).length;

  const dayCounts = new Map<string, number>();
  let totalChars = 0;
  for (const n of inWeek) {
    const key = dateKey(n.createdAt);
    dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
    totalChars += noteCharCount(n.content);
  }
  const days: HeatCell[] = [];
  let peakDay: WeeklyPeakDay | null = null;
  for (let i = 0; i < 7; i += 1) {
    const date = dateKey(addLocalDays(range.start, i));
    const count = dayCounts.get(date) ?? 0;
    days.push({ date, count, level: heatLevel(count) });
    if (count > 0 && (!peakDay || count > peakDay.count)) peakDay = { date, count };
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
  const picks = selectWeeklyPicks(inWeek, userId, range.key, WEEKLY_PICK_COUNT, reviewed);
  const noteCount = inWeek.length;

  return {
    range,
    days,
    notes: sorted,
    noteCount,
    totalChars,
    avgChars: noteCount > 0 ? Math.round(totalChars / noteCount) : 0,
    activeDays: days.filter((c) => c.count > 0).length,
    peakDay,
    previousNoteCount,
    tags,
    tagTotal: tagMap.size,
    picks,
  };
}

/** 可回看的周（按周倒序）：所有写过笔记的周 + 当前周（即使 0 张）；未来周不列入 */
export function weeklyWeekOptions<T extends NoteView>(notes: T[], now: number): WeekOption[] {
  const counts = new Map<string, number>();
  for (const n of activeNotes(notes)) {
    const key = dateKey(weekStart(n.createdAt));
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const currentKey = weekRange(now).key;
  if (!counts.has(currentKey)) counts.set(currentKey, 0);
  return [...counts.keys()]
    .filter((key) => key <= currentKey)
    .sort((a, b) => (a < b ? 1 : a > b ? -1 : 0))
    .map((key) => ({ key, range: weekRangeByKey(key)!, noteCount: counts.get(key) ?? 0 }));
}

/** 从某周出发，找更早（dir=-1）或更晚（dir=1）最近一个有记录的周；没有返回 null */
export function adjacentActiveWeek(options: WeekOption[], fromKey: string, dir: -1 | 1): string | null {
  const active = options.filter((o) => o.noteCount > 0 && (dir < 0 ? o.key < fromKey : o.key > fromKey));
  if (active.length === 0) return null;
  // options 按周倒序：更早的周里第一条最接近；更晚的周里最后一条最接近
  return dir < 0 ? active[0]!.key : active[active.length - 1]!.key;
}