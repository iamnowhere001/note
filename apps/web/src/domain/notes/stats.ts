/** 统计维度计算（纯函数，无 DOM 依赖）：概览、连续记录、月度/年度序列、月详情、时段/星期/字数分布。 */
import { activeNotes, dateKey, noteCharCount, type NoteView } from './view.ts';

export interface DayAggregate {
  count: number;
  chars: number;
}

/** 按本地创建日期聚合未删除笔记的条数与字数 */
export function dayAggregates(notes: NoteView[]): Map<string, DayAggregate> {
  const map = new Map<string, DayAggregate>();
  for (const n of activeNotes(notes)) {
    const key = dateKey(n.createdAt);
    const chars = noteCharCount(n.content);
    const cur = map.get(key);
    if (cur) {
      cur.count += 1;
      cur.chars += chars;
    } else {
      map.set(key, { count: 1, chars });
    }
  }
  return map;
}

/** 本地日历平移月份键（`YYYY-MM`），用于月份前后切换 */
export function shiftMonthKey(ym: string, deltaMonths: number): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y ?? 1970, (m ?? 1) - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** 本地日历平移日期键（按年/月/日构造，避免跨月与夏令时偏差） */
export function shiftDateKey(date: string, deltaDays: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return dateKey(new Date(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + deltaDays).getTime());
}

export interface OverviewStats {
  total: number;
  chars: number;
  /** 有记录的天数（全部时间，去重） */
  days: number;
  /** 当前连续记录天数：今天没写但昨天写了仍算连续 */
  currentStreak: number;
  longestStreak: number;
  maxDayCount: number;
  maxDayCountDate: string | null;
  maxDayChars: number;
  maxDayCharsDate: string | null;
  /** 平均每条笔记字数（四舍五入） */
  avgChars: number;
  firstDate: string | null;
  latestDate: string | null;
}

/** 概览：总数 / 字数 / 记录天数 / 连续记录 / 单日峰值 / 平均每条 */
export function computeOverview(notes: NoteView[], now: number): OverviewStats {
  const agg = dayAggregates(notes);
  const dates = [...agg.keys()].sort();
  let total = 0;
  let chars = 0;
  let maxDayCount = 0;
  let maxDayCountDate: string | null = null;
  let maxDayChars = 0;
  let maxDayCharsDate: string | null = null;
  for (const date of dates) {
    const a = agg.get(date)!;
    total += a.count;
    chars += a.chars;
    if (a.count >= maxDayCount) {
      maxDayCount = a.count;
      maxDayCountDate = date;
    }
    if (a.chars >= maxDayChars) {
      maxDayChars = a.chars;
      maxDayCharsDate = date;
    }
  }
  let longestStreak = 0;
  let run = 0;
  let prev: string | null = null;
  for (const date of dates) {
    run = prev !== null && shiftDateKey(prev, 1) === date ? run + 1 : 1;
    if (run > longestStreak) longestStreak = run;
    prev = date;
  }
  let anchor = dateKey(now);
  if (!agg.has(anchor)) anchor = shiftDateKey(anchor, -1);
  let currentStreak = 0;
  for (let d = anchor; agg.has(d); d = shiftDateKey(d, -1)) currentStreak += 1;
  return {
    total,
    chars,
    days: dates.length,
    currentStreak,
    longestStreak,
    maxDayCount,
    maxDayCountDate,
    maxDayChars,
    maxDayCharsDate,
    avgChars: total > 0 ? Math.round(chars / total) : 0,
    firstDate: dates[0] ?? null,
    latestDate: dates[dates.length - 1] ?? null,
  };
}

export interface SeriesBucket {
  /** `YYYY-MM` */
  key: string;
  label: string;
  count: number;
  chars: number;
}

/** 最近 N 个月（含本月）的条数与字数序列 */
export function monthlySeries(notes: NoteView[], now: number, months = 12): SeriesBucket[] {
  const agg = dayAggregates(notes);
  const byMonth = new Map<string, DayAggregate>();
  for (const [date, a] of agg) {
    const key = date.slice(0, 7);
    const cur = byMonth.get(key);
    if (cur) {
      cur.count += a.count;
      cur.chars += a.chars;
    } else {
      byMonth.set(key, { count: a.count, chars: a.chars });
    }
  }
  const out: SeriesBucket[] = [];
  const base = new Date(now);
  for (let i = months - 1; i >= 0; i -= 1) {
    const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const a = byMonth.get(key);
    out.push({ key, label: `${d.getMonth() + 1}月`, count: a?.count ?? 0, chars: a?.chars ?? 0 });
  }
  return out;
}

/** 指定年份 1–12 月的条数与字数序列 */
export function yearSeries(notes: NoteView[], year: number): SeriesBucket[] {
  const agg = dayAggregates(notes);
  const out: SeriesBucket[] = [];
  for (let m = 1; m <= 12; m += 1) {
    const ym = `${year}-${String(m).padStart(2, '0')}`;
    let count = 0;
    let chars = 0;
    for (const [date, a] of agg) {
      if (date.startsWith(ym)) {
        count += a.count;
        chars += a.chars;
      }
    }
    out.push({ key: ym, label: `${m}月`, count, chars });
  }
  return out;
}

export interface StatDay {
  date: string;
  day: number;
  count: number;
  chars: number;
}

export interface MonthDetail {
  /** `YYYY-MM` */
  key: string;
  year: number;
  month: number;
  /** 整月每一天（含 0 条） */
  days: StatDay[];
  total: number;
  chars: number;
  activeDays: number;
  maxDayCount: number;
  maxDayChars: number;
}

/** 某月详情：整月每天条数/字数 + 月度 5 项指标 */
export function monthDetail(notes: NoteView[], ym: string): MonthDetail {
  const [ys, ms] = ym.split('-');
  const year = Number(ys);
  const month = Number(ms);
  const agg = dayAggregates(notes);
  const dayCount = new Date(year, month, 0).getDate();
  const days: StatDay[] = [];
  let total = 0;
  let chars = 0;
  let activeDays = 0;
  let maxDayCount = 0;
  let maxDayChars = 0;
  for (let day = 1; day <= dayCount; day += 1) {
    const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const a = agg.get(date);
    const count = a?.count ?? 0;
    const dayChars = a?.chars ?? 0;
    total += count;
    chars += dayChars;
    if (count > 0) activeDays += 1;
    if (count > maxDayCount) maxDayCount = count;
    if (dayChars > maxDayChars) maxDayChars = dayChars;
    days.push({ date, day, count, chars: dayChars });
  }
  return { key: ym, year, month, days, total, chars, activeDays, maxDayCount, maxDayChars };
}

/** 指定年份内最近有记录的月份（1–12）；该年无记录返回 null */
export function latestActiveMonth(notes: NoteView[], year: number): number | null {
  let latest: number | null = null;
  for (const n of activeNotes(notes)) {
    const d = new Date(n.createdAt);
    if (d.getFullYear() !== year) continue;
    const m = d.getMonth() + 1;
    if (latest === null || m > latest) latest = m;
  }
  return latest;
}

/** 24 小时记录条数（按本地小时） */
export function hourSeries(notes: NoteView[]): number[] {
  const buckets = Array.from({ length: 24 }, () => 0);
  for (const n of activeNotes(notes)) {
    const h = new Date(n.createdAt).getHours();
    buckets[h] = (buckets[h] ?? 0) + 1;
  }
  return buckets;
}

/** 周日历分布：周一起始，长度 7 */
export function weekdaySeries(notes: NoteView[]): number[] {
  const buckets = Array.from({ length: 7 }, () => 0);
  for (const n of activeNotes(notes)) {
    const idx = (new Date(n.createdAt).getDay() + 6) % 7;
    buckets[idx] = (buckets[idx] ?? 0) + 1;
  }
  return buckets;
}

export type LengthBucketKey = 'le50' | 'le150' | 'le300' | 'le600' | 'gt600';

export const LENGTH_BUCKETS: ReadonlyArray<{ key: LengthBucketKey; max: number }> = [
  { key: 'le50', max: 50 },
  { key: 'le150', max: 150 },
  { key: 'le300', max: 300 },
  { key: 'le600', max: 600 },
  { key: 'gt600', max: Number.POSITIVE_INFINITY },
];

/** 笔记字数分桶：50 字内 / 51–150 / 151–300 / 301–600 / 600 以上 */
export function lengthSeries(notes: NoteView[]): Array<{ key: LengthBucketKey; count: number }> {
  const counts = LENGTH_BUCKETS.map(() => 0);
  for (const n of activeNotes(notes)) {
    const chars = noteCharCount(n.content);
    const idx = LENGTH_BUCKETS.findIndex((b) => chars <= b.max);
    counts[idx] = (counts[idx] ?? 0) + 1;
  }
  return LENGTH_BUCKETS.map((b, i) => ({ key: b.key, count: counts[i] ?? 0 }));
}

/** 一周 × 24 小时矩阵：行 = 周一起始的星期，列 = 本地小时 */
export function weekHourMatrix(notes: NoteView[]): number[][] {
  const grid = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
  for (const n of activeNotes(notes)) {
    const d = new Date(n.createdAt);
    const row = (d.getDay() + 6) % 7;
    const hour = d.getHours();
    const line = grid[row]!;
    line[hour] = (line[hour] ?? 0) + 1;
  }
  return grid;
}

/** 序列峰值下标；全为 0 返回 -1 */
export function peakIndex(values: number[]): number {
  let best = 0;
  let idx = -1;
  for (let i = 0; i < values.length; i += 1) {
    const v = values[i] ?? 0;
    if (v > best) {
      best = v;
      idx = i;
    }
  }
  return idx;
}