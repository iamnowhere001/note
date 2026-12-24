import { describe, expect, it } from 'vitest';
import type { RecallEvent } from './events.ts';
import { buildRecallReport, isRecallSliceEmpty, monthStart, summarizeRecall, weekStart } from './recallReport.ts';

const NOW = new Date(2026, 11, 24, 10, 0, 0).getTime(); // 周四
const at = (y: number, m: number, d: number, h = 9) => new Date(y, m - 1, d, h).getTime();
const ev = (type: RecallEvent['type'], y: number, m: number, d: number, extra: Partial<RecallEvent> = {}): RecallEvent => ({
  type,
  date: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
  at: at(y, m, d),
  ...extra,
});

describe('回看统计 · 本周 / 本月聚合', () => {
  it('本周从本地周一零点开始，本月从 1 日零点开始', () => {
    expect(weekStart(NOW)).toBe(new Date(2026, 11, 21).getTime());
    expect(weekStart(new Date(2026, 11, 27, 23).getTime())).toBe(new Date(2026, 11, 21).getTime()); // 周日仍属本周
    expect(monthStart(NOW)).toBe(new Date(2026, 11, 1).getTime());
  });

  it('只看过/回应过才算回顾天数与重读张数，跳过不算；漫步按步数累加，练过计次', () => {
    const events: RecallEvent[] = [
      ev('review_seen', 2026, 12, 24, { noteId: 'a' }),
      ev('review_seen', 2026, 12, 24, { noteId: 'a' }),
      ev('review_seen', 2026, 12, 23, { noteId: 'b' }),
      ev('review_reply', 2026, 12, 24, { noteId: 'a' }),
      ev('review_reply', 2026, 12, 24),
      ev('review_skip', 2026, 12, 22, { noteId: 'c' }),
      ev('walk_done', 2026, 12, 24, { meta: { steps: 3 } }),
      ev('walk_done', 2026, 12, 23, { meta: { steps: 2 } }),
      ev('lesson_practice', 2026, 12, 22, { meta: { lessonId: 'load' } }),
      ev('review_seen', 2026, 12, 10, { noteId: 'd' }),
      ev('review_seen', 2026, 11, 30, { noteId: 'old' }),
    ];
    const report = buildRecallReport(events, NOW);
    expect(report.week).toEqual({ reviewDays: 2, reviewedNotes: 2, replies: 2, walkSteps: 5, practices: 1 });
    expect(report.month).toEqual({ reviewDays: 3, reviewedNotes: 3, replies: 2, walkSteps: 5, practices: 1 });
    expect(isRecallSliceEmpty(report.week)).toBe(false);
    expect(summarizeRecall([], NOW)).toEqual({ reviewDays: 0, reviewedNotes: 0, replies: 0, walkSteps: 0, practices: 0 });
    expect(isRecallSliceEmpty(summarizeRecall([ev('review_skip', 2026, 12, 24)], NOW))).toBe(true);
  });

  it('异常步数不产生负数或 NaN', () => {
    const events: RecallEvent[] = [
      ev('walk_done', 2026, 12, 24, { meta: { steps: -4 } }),
      ev('walk_done', 2026, 12, 24, { meta: { steps: 'x' } }),
      { ...ev('walk_done', 2026, 12, 24), meta: { steps: Number.NaN } },
    ];
    expect(summarizeRecall(events, weekStart(NOW)).walkSteps).toBe(0);
  });
});