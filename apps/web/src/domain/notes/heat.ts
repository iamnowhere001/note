/** 热力格计算（纯函数，无 DOM 依赖）：按日聚合、档位与侧栏自然周列。 */
import { activeNotes, dateKey, startOfLocalDay, type NoteView } from './view.ts';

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

/** 校验本地日期键：必须是 `YYYY-MM-DD` 且对应真实日历日（如 2026-02-30 无效） */
export function isDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(y ?? 0, (m ?? 1) - 1, d ?? 1);
  return dt.getFullYear() === y && dt.getMonth() === (m ?? 1) - 1 && dt.getDate() === d;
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

export interface HeatWeek {
  /** 该列周一到周日；今天之后的日期为 null（未来占位） */
  days: Array<HeatCell | null>;
  /** 列下方月份标签（如 `12月`）；无标签为 null */
  monthLabel: string | null;
}

function parseDateKey(date: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

/**
 * 把按日升序的热力格排成自然周列（周一开头），最后一列为今天所在周。
 * 列内含某月 1 日就标该月；首列无 1 日时标起始月份。
 */
export function heatWeeks(cells: HeatCell[], weeks = 12): HeatWeek[] {
  if (cells.length === 0 || weeks <= 0) return [];
  const byDate = new Map(cells.map((c) => [c.date, c]));
  const today = parseDateKey(cells[cells.length - 1]!.date);
  const dow = (today.getDay() + 6) % 7; // 周一 = 0
  const firstMonday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - dow - (weeks - 1) * 7);
  const out: HeatWeek[] = [];
  for (let w = 0; w < weeks; w += 1) {
    const days: Array<HeatCell | null> = [];
    let monthLabel: string | null = null;
    for (let r = 0; r < 7; r += 1) {
      const d = new Date(firstMonday.getFullYear(), firstMonday.getMonth(), firstMonday.getDate() + w * 7 + r);
      if (d.getTime() > today.getTime()) {
        days.push(null);
        continue;
      }
      const key = dateKey(d.getTime());
      days.push(byDate.get(key) ?? { date: key, count: 0, level: 0 });
      if (d.getDate() === 1) monthLabel = `${d.getMonth() + 1}月`;
    }
    if (monthLabel === null && w === 0) monthLabel = `${firstMonday.getMonth() + 1}月`;
    out.push({ days, monthLabel });
  }
  return out;
}

