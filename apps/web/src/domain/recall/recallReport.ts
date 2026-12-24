/** 回看统计（R9）：从本机回看事件账本聚合「本周 / 本月」的回看量，纯函数、不上报。 */
import type { RecallEvent } from './events.ts';

export interface RecallSlice {
  /** 有明确回顾动作（看过 / 写过回应）的不同天数 */
  reviewDays: number;
  /** 回顾过的不同笔记数（只看过与回应过的） */
  reviewedNotes: number;
  /** 写下的回应数（卡片回应 + 批次回应） */
  replies: number;
  /** 漫步累计步数 */
  walkSteps: number;
  /** 练过的讲次次数（同一讲练过两次记两次） */
  practices: number;
}

export interface RecallReport {
  week: RecallSlice;
  month: RecallSlice;
}

/** 本周起点：本地周一 00:00（周日也算上一周） */
export function weekStart(now: number): number {
  const d = new Date(now);
  const mondayOffset = (d.getDay() + 6) % 7;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - mondayOffset).getTime();
}

/** 本月起点：本地 1 日 00:00 */
export function monthStart(now: number): number {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}

const EMPTY: RecallSlice = { reviewDays: 0, reviewedNotes: 0, replies: 0, walkSteps: 0, practices: 0 };

/** 聚合 since（含）之后的回看事件；跳过不算回顾天数 */
export function summarizeRecall(events: readonly RecallEvent[], since: number): RecallSlice {
  const days = new Set<string>();
  const notes = new Set<string>();
  let replies = 0;
  let walkSteps = 0;
  let practices = 0;
  for (const ev of events) {
    if (ev.at < since) continue;
    if (ev.type === 'review_seen' || ev.type === 'review_reply') days.add(ev.date);
    if (ev.type === 'review_seen' && ev.noteId) notes.add(ev.noteId);
    if (ev.type === 'review_reply') {
      replies += 1;
      if (ev.noteId) notes.add(ev.noteId);
    }
    if (ev.type === 'walk_done') {
      const steps = typeof ev.meta?.steps === 'number' && Number.isFinite(ev.meta.steps) ? Math.max(0, Math.floor(ev.meta.steps)) : 0;
      walkSteps += steps;
    }
    if (ev.type === 'lesson_practice') practices += 1;
  }
  if (days.size === 0 && notes.size === 0 && replies === 0 && walkSteps === 0 && practices === 0) return EMPTY;
  return { reviewDays: days.size, reviewedNotes: notes.size, replies, walkSteps, practices };
}

export function buildRecallReport(events: readonly RecallEvent[], now: number): RecallReport {
  return { week: summarizeRecall(events, weekStart(now)), month: summarizeRecall(events, monthStart(now)) };
}

export function isRecallSliceEmpty(slice: RecallSlice): boolean {
  return slice.reviewDays === 0 && slice.reviewedNotes === 0 && slice.replies === 0 && slice.walkSteps === 0 && slice.practices === 0;
}
