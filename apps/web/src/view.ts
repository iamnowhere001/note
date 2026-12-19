/** 纯视图计算（无 DOM 依赖，全部可单测）。界面只读本地卡片，这些函数负责分组、统计、搜索与筛选。 */
import { bruteMatches, parseTags, tagNameKey } from '@note/core';

export interface NoteView {
  id: string;
  content: string;
  createdAt: number;
  updatedAt?: number;
  pinned: boolean;
  deletedAt: number | null;
  conflictOf: string | null;
  attachmentIds: string[];
}

export interface DayGroup<T extends NoteView> {
  key: string;
  label: string;
  notes: T[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;

export function startOfLocalDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function dateKey(ts: number): string {
  const d = new Date(ts);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function formatTime(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatFullDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAYS[d.getDay()]} ${formatTime(ts)}`;
}

export function dayLabel(ts: number, now: number): string {
  const today = startOfLocalDay(now);
  const target = startOfLocalDay(ts);
  if (target === today) return '今天';
  if (target === today - DAY_MS) return '昨天';
  const d = new Date(ts);
  const base = `${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAYS[d.getDay()]}`;
  return d.getFullYear() === new Date(now).getFullYear() ? base : `${d.getFullYear()}年${base}`;
}

export function activeNotes<T extends NoteView>(notes: T[]): T[] {
  return notes.filter((n) => n.deletedAt === null);
}

export function sortByCreatedDesc<T extends NoteView>(notes: T[]): T[] {
  return [...notes].sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? -1 : 1));
}

export function splitPinned<T extends NoteView>(notes: T[]): { pinned: T[]; timeline: T[] } {
  const active = activeNotes(notes);
  return {
    pinned: sortByCreatedDesc(active.filter((n) => n.pinned)),
    timeline: sortByCreatedDesc(active.filter((n) => !n.pinned)),
  };
}

export function groupByDay<T extends NoteView>(notes: T[], now: number): DayGroup<T>[] {
  const sorted = sortByCreatedDesc(notes);
  const groups: DayGroup<T>[] = [];
  for (const note of sorted) {
    const key = dateKey(note.createdAt);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.notes.push(note);
    else groups.push({ key, label: dayLabel(note.createdAt, now), notes: [note] });
  }
  return groups;
}

export function computeStats(notes: NoteView[]): { total: number; chars: number; days: number } {
  const active = activeNotes(notes);
  let chars = 0;
  const days = new Set<string>();
  for (const n of active) {
    chars += [...n.content.replace(/\s+/gu, '')].length;
    days.add(dateKey(n.createdAt));
  }
  return { total: active.length, chars, days: days.size };
}

export interface TagCount {
  key: string;
  name: string;
  count: number;
}

export function tagCounts(notes: NoteView[]): TagCount[] {
  const map = new Map<string, TagCount>();
  for (const n of activeNotes(notes)) {
    const seen = new Set<string>();
    for (const t of parseTags(n.content)) {
      if (seen.has(t.key)) continue;
      seen.add(t.key);
      const cur = map.get(t.key);
      if (cur) cur.count += 1;
      else map.set(t.key, { key: t.key, name: t.name, count: 1 });
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'));
}

/** 标签筛选：`读书/认知` 只匹配自身；末尾带 `/*` 匹配自身及所有子标签 */
export function filterByTag<T extends NoteView>(notes: T[], tagQuery: string): T[] {
  const raw = tagNameKey(tagQuery.replace(/^#/, ''));
  const prefix = raw.endsWith('/*');
  const key = prefix ? raw.slice(0, -2) : raw;
  return activeNotes(notes).filter((n) =>
    parseTags(n.content).some((t) => (prefix ? t.key === key || t.key.startsWith(`${key}/`) : t.key === key)),
  );
}

export interface ParsedFilters {
  terms: string[];
  tag: string | null;
  hasImage: boolean;
  pinnedOnly: boolean;
  after: number | null;
  before: number | null;
}

function parseDateArg(s: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const t = new Date(`${s}T00:00:00`).getTime();
  return Number.isNaN(t) ? null : t;
}

export function parseQuery(query: string): ParsedFilters {
  const out: ParsedFilters = { terms: [], tag: null, hasImage: false, pinnedOnly: false, after: null, before: null };
  for (const tok of query.trim().split(/\s+/u)) {
    if (!tok) continue;
    if (tok.startsWith('#') && tok.length > 1) out.tag = tok;
    else if (tok === 'has:image') out.hasImage = true;
    else if (tok === 'is:pinned') out.pinnedOnly = true;
    else if (tok.startsWith('after:')) out.after = parseDateArg(tok.slice(6));
    else if (tok.startsWith('before:')) out.before = parseDateArg(tok.slice(7));
    else out.terms.push(tok);
  }
  return out;
}

export interface SearchHit<T extends NoteView> {
  note: T;
  /** 相关度：命中词次数（越高越靠前），仅用于同一天内的稳定排序 */
  score: number;
}

export function searchNotes<T extends NoteView>(notes: T[], query: string): SearchHit<T>[] {
  const f = parseQuery(query);
  if (
    f.terms.length === 0 &&
    f.tag === null &&
    !f.hasImage &&
    !f.pinnedOnly &&
    f.after === null &&
    f.before === null
  ) {
    return [];
  }
  let pool = activeNotes(notes);
  if (f.tag) pool = filterByTag(pool, f.tag);
  if (f.hasImage) pool = pool.filter((n) => n.attachmentIds.length > 0);
  if (f.pinnedOnly) pool = pool.filter((n) => n.pinned);
  if (f.after !== null) {
    const after = f.after;
    pool = pool.filter((n) => startOfLocalDay(n.createdAt) >= after);
  }
  if (f.before !== null) {
    const before = f.before + DAY_MS;
    pool = pool.filter((n) => startOfLocalDay(n.createdAt) < before);
  }
  const hits: SearchHit<T>[] = [];
  for (const note of pool) {
    if (!f.terms.every((t) => bruteMatches(note.content, t))) continue;
    let score = 0;
    for (const t of f.terms) {
      const re = new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu');
      score += note.content.match(re)?.length ?? 0;
    }
    hits.push({ note, score });
  }
  return hits.sort((a, b) => b.score - a.score || b.note.createdAt - a.note.createdAt);
}

export interface HeatCell {
  date: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export function heatLevel(count: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  if (count <= 2) return 1;
  if (count <= 4) return 2;
  if (count <= 7) return 3;
  return 4;
}

/** 最近 N 天（含今天）按本地日期聚合；返回按日期升序 */
export function heatmap(notes: NoteView[], now: number, days = 365): HeatCell[] {
  const counts = new Map<string, number>();
  for (const n of activeNotes(notes)) {
    const k = dateKey(n.createdAt);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const today = startOfLocalDay(now);
  const cells: HeatCell[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    // 用本地日历逐日回退，避免夏令时造成的小时偏差
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const date = dateKey(d.getTime());
    const count = counts.get(date) ?? 0;
    cells.push({ date, count, level: heatLevel(count) });
  }
  return cells;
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
  const active = activeNotes(notes);
  return scopeTag ? filterByTag(active, scopeTag) : active;
}

/** 从候选里随机取一条，尽量避开最近展示过的 20 条 */
export function pickRandom<T extends { id: string }>(items: T[], recent: string[], rnd: () => number = Math.random): T | null {
  if (items.length === 0) return null;
  const recentSet = new Set(recent.slice(-20));
  const fresh = items.filter((x) => !recentSet.has(x.id));
  const pool = fresh.length > 0 ? fresh : items;
  return pool[Math.floor(rnd() * pool.length)] ?? pool[0] ?? null;
}
