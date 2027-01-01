/** 笔记视图的基础类型、列表基础与日期时间格式化（M101-04 自 view.ts 拆出；纯函数、无 DOM 依赖）。 */

export interface NoteView {
  id: string;
  content: string;
  createdAt: number;
  updatedAt?: number;
  pinned: boolean;
  deletedAt: number | null;
  conflictOf: string | null;
  attachmentIds: string[];
  unlockAt?: number | null;
}

/** 日签（日历撕页）：月栏 / 大号日数字 / 标题（今天 · 昨天 · 周几）/ 跨年时补年份 */
export interface DayFolio {
  month: string;
  day: string;
  title: string;
  year: string | null;
}

export interface DayGroup<T extends NoteView> {
  key: string;
  label: string;
  /** 日签字段（按日分组时提供；按年等其他分组可省略，回退为文字标题） */
  folio?: DayFolio;
  notes: T[];
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;

export function activeNotes<T extends NoteView>(notes: T[]): T[] {
  return notes.filter((n) => n.deletedAt === null);
}

export function sortByCreatedDesc<T extends NoteView>(notes: T[]): T[] {
  return [...notes].sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? -1 : 1));
}

export function startOfLocalDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

// 单日区间缓存：时间线、统计、热力图按时间有序遍历，绝大多数相邻时间戳落在同一天，命中时无需再构造 Date
let dayKeyStart = Number.NaN;
let dayKeyEnd = Number.NaN;
let dayKeyValue = '';

export function dateKey(ts: number): string {
  if (ts >= dayKeyStart && ts < dayKeyEnd) return dayKeyValue;
  const d = new Date(ts);
  const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (!Number.isFinite(ts)) return value;
  d.setHours(0, 0, 0, 0);
  const next = new Date(d);
  next.setDate(next.getDate() + 1);
  dayKeyStart = d.getTime();
  dayKeyEnd = next.getTime();
  dayKeyValue = value;
  return value;
}

export function formatTime(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** 笔记菜单里的「写于 / 编辑于」短时间：同年省略年份，跨年补年份 */
export function formatMonthDayTime(ts: number, now: number): string {
  const d = new Date(ts);
  const base = `${d.getMonth() + 1}月${d.getDate()}日 ${formatTime(ts)}`;
  return d.getFullYear() === new Date(now).getFullYear() ? base : `${d.getFullYear()}年${base}`;
}

export function formatFullDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAYS[d.getDay()]} ${formatTime(ts)}`;
}

/** 笔记时间（参考 flomo）：完整日期时间 YYYY-MM-DD HH:mm，笔记脱离分组头也能独立读出时间 */
export function formatCardTime(ts: number): string {
  return `${dateKey(ts)} ${formatTime(ts)}`;
}

/** Android 手机壳卡片时间（M187-01）：当天只显示 HH:mm（日签分组已给日期），同年 MM-DD HH:mm，跨年保留完整 */
export function formatCardTimeCompact(ts: number, now: number): string {
  const d = new Date(ts);
  const n = new Date(now);
  if (d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate()) {
    return formatTime(ts);
  }
  if (d.getFullYear() !== n.getFullYear()) return formatCardTime(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${mm}-${dd} ${formatTime(ts)}`;
}

/** 回收站「删除于」：精确到秒 YYYY-MM-DD HH:mm:ss（同一分钟内反复删除也能分辨先后） */
export function formatDateTimeSec(ts: number): string {
  return `${dateKey(ts)} ${formatTime(ts)}:${String(new Date(ts).getSeconds()).padStart(2, '0')}`;
}

export function dayLabel(ts: number, now: number): string {
  const today = startOfLocalDay(now);
  const target = startOfLocalDay(ts);
  if (target === today) return '今天';
  // 用本地日历回退一天，避免夏令时切换日「今天 - 24h」不等于昨天零点
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (target === yesterday.getTime()) return '昨天';
  const d = new Date(ts);
  const base = `${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAYS[d.getDay()]}`;
  return d.getFullYear() === new Date(now).getFullYear() ? base : `${d.getFullYear()}年${base}`;
}

/** 日签结构化字段：与 dayLabel 同源（今天 / 昨天 / 周几），供日分组头排版使用 */
export function dayFolioOf(ts: number, now: number): DayFolio {
  const d = new Date(ts);
  const label = dayLabel(ts, now);
  return {
    month: `${d.getMonth() + 1}月`,
    day: String(d.getDate()),
    title: label === '今天' || label === '昨天' ? label : (WEEKDAYS[d.getDay()] ?? ''),
    year: d.getFullYear() === new Date(now).getFullYear() ? null : String(d.getFullYear()),
  };
}