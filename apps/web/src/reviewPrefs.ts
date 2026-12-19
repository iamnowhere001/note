/** 回顾偏好与本地盐值（v3.0 §3.6 / §3.10 / ADR-0009）：设备本地持久化，不进入同步 settings、不写服务器 */
import { dateKey } from './view.ts';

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
}

export const DEFAULT_REVIEW_PREFS: ReviewPrefs = { scopeTag: null, count: 5, minAgeDays: 7, remindAt: null };
/** 打开回顾提醒开关时使用的默认时刻 */
export const DEFAULT_REMIND_AT = '21:00';

/** 开关式提醒：关闭清空时间，开启保留已有时间或补默认时刻；其余偏好不变 */
export function setReviewReminder(prefs: ReviewPrefs, enabled: boolean, defaultAt = DEFAULT_REMIND_AT): ReviewPrefs {
  if (!enabled) return { ...prefs, remindAt: null };
  return { ...prefs, remindAt: prefs.remindAt ?? defaultAt };
}

export interface PrefsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const PREFS_KEY = 'note.review.prefs';
const SALT_PREFIX = 'note.review.salt.';
const REMINDED_PREFIX = 'note.review.reminded.';
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

function defaultStorage(): PrefsStorage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function normalizeReviewPrefs(raw: unknown): ReviewPrefs {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_REVIEW_PREFS };
  const obj = raw as Record<string, unknown>;
  const count = REVIEW_COUNTS.includes(obj.count as ReviewCount) ? (obj.count as ReviewCount) : DEFAULT_REVIEW_PREFS.count;
  const age = REVIEW_AGES.includes(obj.minAgeDays as ReviewAge)
    ? (obj.minAgeDays as ReviewAge)
    : DEFAULT_REVIEW_PREFS.minAgeDays;
  const scopeTag = typeof obj.scopeTag === 'string' && obj.scopeTag.trim().length > 0 ? obj.scopeTag : null;
  const remindAt = typeof obj.remindAt === 'string' && TIME_RE.test(obj.remindAt) ? obj.remindAt : null;
  return { scopeTag, count, minAgeDays: age, remindAt };
}

export function readReviewPrefs(storage: PrefsStorage | null = defaultStorage()): ReviewPrefs {
  if (!storage) return { ...DEFAULT_REVIEW_PREFS };
  try {
    const raw = storage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_REVIEW_PREFS };
    return normalizeReviewPrefs(JSON.parse(raw) as unknown);
  } catch {
    return { ...DEFAULT_REVIEW_PREFS };
  }
}

const listeners = new Set<() => void>();

/** 订阅回顾偏好变更：设置弹窗改完偏好后，底层仍未卸载的回顾页需要立即刷新 */
export function subscribeReviewPrefs(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function writeReviewPrefs(prefs: ReviewPrefs, storage: PrefsStorage | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(PREFS_KEY, JSON.stringify(normalizeReviewPrefs(prefs)));
  } catch {
    // 配额不足时忽略偏好持久化，不影响卡片数据
  }
  for (const listener of [...listeners]) listener();
}

/** 当天本地盐值：默认 0；「换一批」+1，仅影响本机当天 */
export function readReviewSalt(date: string, storage: PrefsStorage | null = defaultStorage()): number {
  if (!storage) return 0;
  try {
    const raw = storage.getItem(SALT_PREFIX + date);
    const n = raw === null ? 0 : Number.parseInt(raw, 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function bumpReviewSalt(date: string, storage: PrefsStorage | null = defaultStorage()): number {
  const next = readReviewSalt(date, storage) + 1;
  try {
    storage?.setItem(SALT_PREFIX + date, String(next));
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

export function wasReviewReminded(date: string, storage: PrefsStorage | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(REMINDED_PREFIX + date) === '1';
  } catch {
    return false;
  }
}

export function markReviewReminded(date: string, storage: PrefsStorage | null = defaultStorage()): void {
  try {
    storage?.setItem(REMINDED_PREFIX + date, '1');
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
  storage: PrefsStorage | null = defaultStorage(),
): boolean {
  const at = parseRemindAt(prefs.remindAt);
  if (!at) return false;
  const date = dateKey(now);
  if (wasReviewReminded(date, storage)) return false;
  const d = new Date(now);
  return d.getHours() * 60 + d.getMinutes() >= at.hour * 60 + at.minute;
}
