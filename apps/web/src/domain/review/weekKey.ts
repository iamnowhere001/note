/** 本地自然周（周一起）的周键计算（纯函数）：路由与周报共用，单独成模块避免路由把周报逻辑带进首屏。 */
import { dateKey, startOfLocalDay } from '../notes/view.ts';

export interface WeekRange {
  /** 周一本地日期 YYYY-MM-DD，作为该周的稳定键 */
  key: string;
  /** 周一 00:00（含） */
  start: number;
  /** 下周一 00:00（不含） */
  end: number;
}

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** 周内某天的本地零点：按本地日历逐日相加，避免夏令时偏移 */
export function addLocalDays(ts: number, days: number): number {
  const d = new Date(ts);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

/** 合法本地日期键（YYYY-MM-DD，真实存在的日期）的零点；非法返回 null */
export function parseLocalDateKey(date: string): number | null {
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