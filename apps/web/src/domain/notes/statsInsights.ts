/** 记录统计的「意义层」：成长台阶、节律画像、月度变化与主题占比（纯函数，无 DOM 依赖）。 */
import { dayAggregates, monthlySeries } from './stats.ts';
import { dateKey, type NoteView } from './view.ts';

/** 成长台阶：累计记录天数里程碑 */
export const GROWTH_STEPS = [1, 7, 30, 100, 365, 1000] as const;

export interface GrowthStepState {
  days: number;
  achieved: boolean;
  /** 已抵达的最高一阶 */
  current: boolean;
  /** 尚未抵达的下一阶：从上一阶走到这一阶的进度 0–1 */
  progress: number;
}

export interface GrowthLadder {
  steps: GrowthStepState[];
  nextDays: number | null;
  remaining: number;
  /** 已抵达的最高台阶下标；-1 表示尚未起步 */
  reached: number;
}

/** 按累计记录天数计算成长台阶：已抵达、当前所在阶与下一阶进度 */
export function growthLadder(days: number): GrowthLadder {
  const safe = Math.max(0, Math.floor(days));
  const steps: GrowthStepState[] = GROWTH_STEPS.map((value) => ({
    days: value,
    achieved: safe >= value,
    current: false,
    progress: 0,
  }));
  let reached = -1;
  for (let i = 0; i < steps.length; i += 1) {
    if (steps[i]!.achieved) reached = i;
  }
  if (reached >= 0) steps[reached]!.current = true;
  const nextIndex = reached + 1;
  let nextDays: number | null = null;
  let remaining = 0;
  if (nextIndex < steps.length) {
    nextDays = steps[nextIndex]!.days;
    remaining = nextDays - safe;
    const base = reached >= 0 ? steps[reached]!.days : 0;
    const span = nextDays - base;
    steps[nextIndex]!.progress = span > 0 ? Math.min(1, Math.max(0, (safe - base) / span)) : 0;
  }
  return { steps, nextDays, remaining, reached };
}

export type HourPeriodKey = 'morning' | 'afternoon' | 'evening' | 'night';

const PERIOD_ORDER: readonly HourPeriodKey[] = ['morning', 'afternoon', 'evening', 'night'];

/** 时段归类：上午 5–11 / 午后 12–17 / 傍晚到睡前 18–22 / 深夜 23–4 */
export function hourPeriodOf(hour: number): HourPeriodKey {
  if (hour >= 5 && hour <= 11) return 'morning';
  if (hour >= 12 && hour <= 17) return 'afternoon';
  if (hour >= 18 && hour <= 22) return 'evening';
  return 'night';
}

export interface RhythmProfile {
  peakHour: number | null;
  peakHourCount: number;
  peakPeriod: HourPeriodKey | null;
  /** 峰值时段占全部记录的比例 0–1 */
  peakPeriodShare: number;
  /** 0 = 周一 … 6 = 周日 */
  peakWeekday: number | null;
  peakWeekdayCount: number;
  total: number;
}

/** 由小时/星期分布归纳「最常落笔的时段、时段占比与星期」 */
export function rhythmProfile(hours: number[], weekdays: number[]): RhythmProfile {
  const total = hours.reduce((sum, n) => sum + n, 0);
  let peakHour: number | null = null;
  let peakHourCount = 0;
  hours.forEach((n, h) => {
    if (n > peakHourCount) {
      peakHourCount = n;
      peakHour = h;
    }
  });
  const periodSums: Record<HourPeriodKey, number> = { morning: 0, afternoon: 0, evening: 0, night: 0 };
  hours.forEach((n, h) => {
    periodSums[hourPeriodOf(h)] += n;
  });
  let peakPeriod: HourPeriodKey | null = null;
  let peakPeriodCount = 0;
  for (const key of PERIOD_ORDER) {
    if (periodSums[key] > peakPeriodCount) {
      peakPeriodCount = periodSums[key];
      peakPeriod = key;
    }
  }
  let peakWeekday: number | null = null;
  let peakWeekdayCount = 0;
  weekdays.forEach((n, i) => {
    if (n > peakWeekdayCount) {
      peakWeekdayCount = n;
      peakWeekday = i;
    }
  });
  return {
    peakHour,
    peakHourCount,
    peakPeriod,
    peakPeriodShare: total > 0 ? peakPeriodCount / total : 0,
    peakWeekday,
    peakWeekdayCount,
    total,
  };
}

export interface MonthPulse {
  currentCount: number;
  previousCount: number;
  currentChars: number;
  previousChars: number;
}

/** 本月与上月的条数/字数对比（跨年按本地日历取连续两个月） */
export function monthPulse(notes: NoteView[], now: number): MonthPulse {
  const series = monthlySeries(notes, now, 2);
  const previous = series[0];
  const current = series[1];
  return {
    currentCount: current?.count ?? 0,
    previousCount: previous?.count ?? 0,
    currentChars: current?.chars ?? 0,
    previousChars: previous?.chars ?? 0,
  };
}

/** 今天写下的卡片数（本地日历） */
export function todayCount(notes: NoteView[], now: number): number {
  return dayAggregates(notes).get(dateKey(now))?.count ?? 0;
}

export interface TagShare {
  name: string;
  count: number;
  /** 占全部标签出现次数的比例 0–1 */
  share: number;
}

/** 最高频标签及其占比；无标签返回 null */
export function topTagShare(tags: ReadonlyArray<{ name: string; count: number }>): TagShare | null {
  const total = tags.reduce((sum, t) => sum + t.count, 0);
  const top = tags[0];
  if (!top || total <= 0 || top.count <= 0) return null;
  return { name: top.name, count: top.count, share: top.count / total };
}
