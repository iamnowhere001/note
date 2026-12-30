/** 回顾偏好与本地盐值（v3.0 §3.6 / §3.10 / ADR-0009）：设备本地持久化，不进入同步 settings、不写服务器 */
import { dateKey } from '../notes/view.ts';
import { createLocalJsonPref, defaultPrefStorage, type PrefStorage } from '../prefs/localPref.ts';

export const REVIEW_COUNTS = [3, 5, 7] as const;
export const REVIEW_AGES = [3, 7, 30] as const;
export type ReviewCount = (typeof REVIEW_COUNTS)[number];
export type ReviewAge = (typeof REVIEW_AGES)[number];

export interface ReviewPrefs {
  /** 范围标签 key（null = 全部） */
  scopeTag: string | null;
  count: ReviewCount;
  minAgeDays: ReviewAge;
  /** 提醒时间 "HH:MM"；null = 关闭 */
  remindAt: string | null;
  /** 回顾节律（M7-02）：久未回顾加权 + 轻度间隔；关闭后与 M6 选卡完全一致 */
  rhythm: boolean;
}

export const DEFAULT_REVIEW_PREFS: ReviewPrefs = {
  scopeTag: null,
  count: 5,
  minAgeDays: 7,
  remindAt: null,
  rhythm: true,
};
/** 打开回顾提醒开关时使用的默认时刻 */
export const DEFAULT_REMIND_AT = '21:00';

/** 开关式提醒：关闭清空时间，开启保留已有时间或补默认时刻；其余偏好不变 */
export function setReviewReminder(prefs: ReviewPrefs, enabled: boolean, defaultAt = DEFAULT_REMIND_AT): ReviewPrefs {
  if (!enabled) return { ...prefs, remindAt: null };
  return { ...prefs, remindAt: prefs.remindAt ?? defaultAt };
}

export type PrefsStorage = PrefStorage;

const PREFS_KEY = 'note.review.prefs';
const SALT_PREFIX = 'note.review.salt.';
const REMINDED_PREFIX = 'note.review.reminded.';
const DONE_PREFIX = 'note.review.done.';
export const REVIEW_SEEN_KEY = 'note.review.seen';
const SEEN_KEY = REVIEW_SEEN_KEY;
/** 每张笔记最多保留的已回顾日期数（只用于节律加权，旧日期影响很小） */
export const MAX_SEEN_DATES = 8;
export const MAX_SEEN_NOTES = 5000;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function normalizeReviewPrefs(raw: unknown): ReviewPrefs {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_REVIEW_PREFS };
  const obj = raw as Record<string, unknown>;
  const count = REVIEW_COUNTS.includes(obj.count as ReviewCount)
    ? (obj.count as ReviewCount)
    : DEFAULT_REVIEW_PREFS.count;
  const age = REVIEW_AGES.includes(obj.minAgeDays as ReviewAge)
    ? (obj.minAgeDays as ReviewAge)
    : DEFAULT_REVIEW_PREFS.minAgeDays;
  const scopeTag = typeof obj.scopeTag === 'string' && obj.scopeTag.trim().length > 0 ? obj.scopeTag : null;
  const remindAt = typeof obj.remindAt === 'string' && TIME_RE.test(obj.remindAt) ? obj.remindAt : null;
  const rhythm = typeof obj.rhythm === 'boolean' ? obj.rhythm : DEFAULT_REVIEW_PREFS.rhythm;
  return { scopeTag, count, minAgeDays: age, remindAt, rhythm };
}

const reviewPref = createLocalJsonPref<ReviewPrefs>(PREFS_KEY, normalizeReviewPrefs, () => ({
  ...DEFAULT_REVIEW_PREFS,
}));

export function readReviewPrefs(storage: PrefsStorage | null = defaultPrefStorage()): ReviewPrefs {
  return reviewPref.read(storage);
}

const listeners = new Set<() => void>();

/** 订阅回顾偏好变更：设置弹窗改完偏好后，底层仍未卸载的回顾页需要立即刷新 */
export function subscribeReviewPrefs(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function writeReviewPrefs(prefs: ReviewPrefs, storage: PrefsStorage | null = defaultPrefStorage()): void {
  if (!storage) return;
  reviewPref.write(prefs, storage);
  for (const listener of [...listeners]) listener();
}

/** 当天本地盐值：默认 0；「换一批」+1，仅影响本机当天 */
export function readReviewSalt(date: string, storage: PrefsStorage | null = defaultPrefStorage()): number {
  if (!storage) return 0;
  try {
    const raw = storage.getItem(SALT_PREFIX + date);
    const n = raw === null ? 0 : Number.parseInt(raw, 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function bumpReviewSalt(date: string, storage: PrefsStorage | null = defaultPrefStorage()): number {
  const next = readReviewSalt(date, storage) + 1;
  try {
    storage?.setItem?.(SALT_PREFIX + date, String(next));
  } catch {
    // ignore
  }
  return next;
}

export function parseRemindAt(hhmm: string | null | undefined): { hour: number; minute: number } | null {
  if (typeof hhmm !== 'string') return null;
  const m = TIME_RE.exec(hhmm);
  if (!m) return null;
  return { hour: Number(m[1]), minute: Number(m[2]) };
}

export function wasReviewReminded(date: string, storage: PrefsStorage | null = defaultPrefStorage()): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(REMINDED_PREFIX + date) === '1';
  } catch {
    return false;
  }
}

export function markReviewReminded(date: string, storage: PrefsStorage | null = defaultPrefStorage()): void {
  try {
    storage?.setItem?.(REMINDED_PREFIX + date, '1');
  } catch {
    // ignore
  }
}

/**
 * 提醒是否到期：设置了提醒时间、今天尚未提醒过、当前本地时间已过提醒时刻。
 * 应用未运行时错过的提醒会在下次启动后的首次检查触发（仍按当天去重）。
 */
export function reviewReminderDue(
  now: number,
  prefs: ReviewPrefs,
  storage: PrefsStorage | null = defaultPrefStorage(),
): boolean {
  const at = parseRemindAt(prefs.remindAt);
  if (!at) return false;
  const date = dateKey(now);
  if (wasReviewReminded(date, storage)) return false;
  const d = new Date(now);
  return d.getHours() * 60 + d.getMinutes() >= at.hour * 60 + at.minute;
}

/** 本地日期 YYYY-MM-DD 合法性（只认这种格式，其余忽略） */
function isDateKey(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]);
}

/** 校验并收敛已回顾记录：noteId → 最近回顾过的本地日期（升序，最多 MAX_SEEN_DATES 个） */
export function normalizeReviewedDates(raw: unknown): Record<string, string[]> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, string[]> = {};
  let kept = 0;
  for (const [id, dates] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof id !== 'string' || id.length === 0 || id.length > 128 || !Array.isArray(dates)) continue;
    const clean = [...new Set(dates.filter(isDateKey))].sort().slice(-MAX_SEEN_DATES);
    if (clean.length > 0 && kept < MAX_SEEN_NOTES) {
      out[id] = clean;
      kept += 1;
    }
  }
  return out;
}

/** 已回顾记录（M7-02）：noteId → 最近回顾过的本地日期（升序，最多 MAX_SEEN_DATES 个），只存设备本地 */
export function readReviewedDates(storage: PrefsStorage | null = defaultPrefStorage()): Record<string, string[]> {
  if (!storage) return {};
  try {
    const raw = storage.getItem(SEEN_KEY);
    if (!raw) return {};
    return normalizeReviewedDates(JSON.parse(raw) as unknown);
  } catch {
    return {};
  }
}

/** 记录今天在回顾页看到的笔记：按日期去重、每张保留最近若干次，并顺便清理最久未回顾的旧条目 */
export function recordReviewed(
  date: string,
  noteIds: readonly string[],
  storage: PrefsStorage | null = defaultPrefStorage(),
): void {
  if (!storage || !isDateKey(date) || noteIds.length === 0) return;
  try {
    const map = readReviewedDates(storage);
    for (const id of noteIds) {
      if (typeof id !== 'string' || id.length === 0) continue;
      const prev = map[id] ?? [];
      if (prev[prev.length - 1] === date || prev.includes(date)) continue;
      map[id] = [...prev, date].sort().slice(-MAX_SEEN_DATES);
    }
    const ids = Object.keys(map);
    if (ids.length > MAX_SEEN_NOTES) {
      ids.sort((a, b) => {
        const la = map[a]![map[a]!.length - 1]!;
        const lb = map[b]![map[b]!.length - 1]!;
        return lb.localeCompare(la) || a.localeCompare(b);
      });
      for (const id of ids.slice(MAX_SEEN_NOTES)) delete map[id];
    }
    storage?.setItem?.(SEEN_KEY, JSON.stringify(map));
  } catch {
    // 配额不足或存储不可用时忽略：已回顾记录只影响节律加权，不影响笔记数据
  }
}

const doneListeners = new Set<() => void>();

/** 订阅「已回顾」标记变化（M7-05 托盘小标记用；与具体存储无关，回调里自行按日期读取） */
export function subscribeReviewDone(listener: () => void): () => void {
  doneListeners.add(listener);
  return () => {
    doneListeners.delete(listener);
  };
}

/** 今日是否已回顾（M7-05 托盘小标记用；设备本地） */
export function markReviewDone(date: string, storage: PrefsStorage | null = defaultPrefStorage()): void {
  try {
    storage?.setItem?.(DONE_PREFIX + date, '1');
  } catch {
    // ignore
  }
  for (const listener of doneListeners) listener();
}

export function wasReviewDone(date: string, storage: PrefsStorage | null = defaultPrefStorage()): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(DONE_PREFIX + date) === '1';
  } catch {
    return false;
  }
}

/** 把某个标签设为每日回顾范围（R7 收尾：认知地图区域面板用；传 null 清空） */
export function withScopeTag(prefs: ReviewPrefs, scopeTag: string | null): ReviewPrefs {
  const clean = scopeTag && scopeTag.trim().length > 0 ? scopeTag.trim() : null;
  return { ...prefs, scopeTag: clean };
}
