/** 时间胶囊的日期换算与展示（M8-02 / ADR-0016）。日期一律按本地自然日零点。 */
import { isSealed, isUnlocked, unlockAtOf, type CapsuleLike } from '@note/core';
import { startOfLocalDay } from './view.ts';

/** 本地日期字符串 YYYY-MM-DD → 当天零点毫秒；非法返回 null */
export function parseLocalDate(date: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(y, mo - 1, d, 0, 0, 0, 0);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return dt.getTime();
}

function toDateInputValue(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** 可选的最早解锁日：明天（今天零点已经过去，不能选今天） */
export function minCapsuleDate(now: number): string {
  const d = new Date(startOfLocalDay(now));
  d.setDate(d.getDate() + 1);
  return toDateInputValue(d.getTime());
}

export function formatUnlockDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

/** 校验胶囊解锁日期：必须是今天之后的本地零点；返回毫秒或 null */
export function resolveCapsuleUnlockAt(date: string, now: number): { ok: true; unlockAt: number } | { ok: false; reason: 'missing' | 'past' } {
  if (!date) return { ok: false, reason: 'missing' };
  const at = parseLocalDate(date);
  if (at === null) return { ok: false, reason: 'missing' };
  if (at <= now) return { ok: false, reason: 'past' };
  return { ok: true, unlockAt: at };
}

/**
 * 时间胶囊可见性的稳定时钟：同一组已解锁/封存边界内返回恒定值。
 * 分钟时钟变化但没有胶囊跨过解锁时刻时，下游可见集与派生统计不必重算。
 */
export function capsuleClock<T extends CapsuleLike>(notes: T[], now: number): number {
  let maxUnlocked: number | null = null;
  let minSealed: number | null = null;
  for (const n of notes) {
    const at = unlockAtOf(n);
    if (at === null) continue;
    if (at <= now) {
      if (maxUnlocked === null || at > maxUnlocked) maxUnlocked = at;
    } else if (minSealed === null || at < minSealed) {
      minSealed = at;
    }
  }
  // 用最早封存时刻前一毫秒作代表值：晚于所有已解锁、早于所有封存，且不随 now 抖动
  if (minSealed !== null) return minSealed - 1;
  return maxUnlocked ?? 0;
}

export function visibleNotes<T extends CapsuleLike>(notes: T[], now: number): T[] {
  return notes.filter((n) => isUnlocked(n, now));
}

export function sealedNotes<T extends CapsuleLike>(notes: T[], now: number): T[] {
  return notes.filter((n) => isSealed(n, now));
}
