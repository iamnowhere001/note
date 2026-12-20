import { describe, expect, it } from 'vitest';
import { reviewHashHex, selectDailyReview, type ReviewCandidate, type ReviewOptions } from './review.ts';

const NOW = new Date(2026, 11, 19, 20, 0, 0).getTime();
const DAY = 24 * 60 * 60 * 1000;

function candidates(n: number): ReviewCandidate[] {
  return Array.from({ length: n }, (_, i) => ({ id: `note-${i}`, createdAt: NOW - (i + 8) * DAY }));
}

function opts(over: Partial<ReviewOptions> = {}): ReviewOptions {
  return { now: NOW, minAgeDays: 7, count: 5, userId: 'me@example.com', salt: 0, date: '2026-12-19', ...over };
}

describe('每日回顾确定性选卡（v3.0 §3.6）', () => {
  it('同一天、同一用户、同一批候选：多次调用结果一致，且与输入顺序无关', () => {
    const list = candidates(60);
    const a = selectDailyReview(list, opts());
    const b = selectDailyReview(list, opts());
    const reversed = selectDailyReview([...list].reverse(), opts());
    expect(a).toEqual(b);
    expect(a).toEqual(reversed);
    expect(a).toHaveLength(5);
  });

  it('只选创建时间早于最短年龄的卡片；不足 N 张时返回现有的全部', () => {
    const list = [
      ...candidates(3),
      { id: 'fresh', createdAt: NOW - 2 * DAY },
      { id: 'edge-new', createdAt: NOW - 7 * DAY + 1 },
    ];
    const picked = selectDailyReview(list, opts({ count: 7 }));
    expect(picked).toHaveLength(3);
    expect(picked).not.toContain('fresh');
    expect(picked).not.toContain('edge-new');
    expect(selectDailyReview([], opts())).toEqual([]);
  });

  it('本地盐值 +1 后按同一算法重选（结果随盐值变化）', () => {
    const list = candidates(80);
    const base = selectDailyReview(list, opts({ salt: 0 }));
    const next = selectDailyReview(list, opts({ salt: 1 }));
    expect(next).toHaveLength(5);
    expect(next).not.toEqual(base);
  });

  it('不同用户或不同日期得到不同回顾组', () => {
    const list = candidates(80);
    const a = selectDailyReview(list, opts());
    const otherUser = selectDailyReview(list, opts({ userId: 'other@example.com' }));
    const otherDay = selectDailyReview(list, opts({ date: '2026-12-20' }));
    expect(otherUser).not.toEqual(a);
    expect(otherDay).not.toEqual(a);
  });

  it('哈希为 64 位 FNV-1a 且输入格式固定（跨设备可复现）', () => {
    expect(reviewHashHex('note-1', 'me@example.com', '2026-12-19')).toMatch(/^[0-9a-f]{16}$/);
    // 固定快照：算法或输入格式变化会在此暴露
    expect(reviewHashHex('note-1', 'me@example.com', '2026-12-19')).toBe('e0ab1f68ce7e2383');
    expect(reviewHashHex('note-1', 'me@example.com', '2026-12-19', 1)).not.toBe(
      reviewHashHex('note-1', 'me@example.com', '2026-12-19'),
    );
  });
});

import { selectRhythmicReview, type ReviewRhythm } from './review.ts';

function rhythm(over: Partial<ReviewRhythm> = {}): ReviewRhythm {
  return { reviewedDates: {}, ...over };
}

describe('回顾节律：久未回顾加权与轻度间隔（M7-02）', () => {
  it('同一输入多次调用一致且与候选顺序无关；换一批（salt+1）结果变化', () => {
    const list = candidates(60);
    const reviewedDates = { 'note-0': ['2026-12-10'], 'note-3': ['2026-12-18'], 'note-9': ['2026-11-20'] };
    const a = selectRhythmicReview(list, opts(), rhythm({ reviewedDates }));
    const b = selectRhythmicReview(list, opts(), rhythm({ reviewedDates }));
    const reversed = selectRhythmicReview([...list].reverse(), opts(), rhythm({ reviewedDates }));
    expect(a).toEqual(b);
    expect(a).toEqual(reversed);
    expect(a).toHaveLength(5);
    const shuffled = selectRhythmicReview(list, opts({ salt: 1 }), rhythm({ reviewedDates }));
    expect(shuffled).toHaveLength(5);
    expect(shuffled).not.toEqual(a);
  });

  it('weight=0 且 spacingDays=0 时与 M6 原选卡完全一致', () => {
    const list = candidates(80);
    const reviewedDates = { 'note-1': ['2026-12-18'], 'note-7': ['2026-12-01'], 'note-20': ['2026-12-19'] };
    for (const salt of [0, 1, 2]) {
      const old = selectDailyReview(list, opts({ salt }));
      const next = selectRhythmicReview(list, opts({ salt }), rhythm({ reviewedDates, weight: 0, spacingDays: 0 }));
      expect(next).toEqual(old);
    }
  });

  it('轻度间隔：间隔内刚回顾过的卡片让位，不进入首选', () => {
    const list = candidates(40);
    // note-10..note-14 昨天刚回顾过（间隔 3 天内）
    const recent: Record<string, string[]> = {};
    for (let i = 10; i < 15; i += 1) recent[`note-${i}`] = ['2026-12-18'];
    const picked = selectRhythmicReview(list, opts(), rhythm({ reviewedDates: recent, spacingDays: 3 }));
    expect(picked).toHaveLength(5);
    for (const id of picked) expect(recent[id]).toBeUndefined();
  });

  it('候选不足时用间隔内的卡片补位，且距上次回顾更久的优先', () => {
    const list = [
      { id: 'a', createdAt: NOW - 40 * DAY },
      { id: 'b', createdAt: NOW - 40 * DAY },
      { id: 'c', createdAt: NOW - 40 * DAY },
    ];
    const reviewedDates = { a: ['2026-12-17'], b: ['2026-12-10'], c: ['2026-12-16'] };
    const picked = selectRhythmicReview(list, opts({ count: 3 }), rhythm({ reviewedDates, spacingDays: 5 }));
    expect(picked).toEqual(['b', 'c', 'a']);
  });

  it('久未回顾加权：weight=1 时最久未回顾（未回顾过则距创建最久）的卡片排前面', () => {
    const list = [
      { id: 'old-never', createdAt: NOW - 90 * DAY },
      { id: 'recently-seen', createdAt: NOW - 90 * DAY },
      { id: 'mid-never', createdAt: NOW - 20 * DAY },
      { id: 'stale-seen', createdAt: NOW - 90 * DAY },
    ];
    const reviewedDates = { 'recently-seen': ['2026-12-18'], 'stale-seen': ['2026-11-10'] };
    const picked = selectRhythmicReview(
      list,
      opts({ count: 2 }),
      rhythm({ reviewedDates, weight: 1, spacingDays: 0, recencyDays: 30 }),
    );
    expect(picked).toEqual(['old-never', 'stale-seen']);
  });

  it('当天记录的回顾日期不参与当天选卡，只认严格早于今天的回顾', () => {
    const list = candidates(30);
    const before = selectRhythmicReview(list, opts(), rhythm({ reviewedDates: { 'note-2': ['2026-12-10'] } }));
    const sameDay = selectRhythmicReview(
      list,
      opts(),
      rhythm({ reviewedDates: { 'note-2': ['2026-12-10', '2026-12-19'] } }),
    );
    expect(sameDay).toEqual(before);
    // 只有当天记录时等同于从未回顾过
    const onlyToday = selectRhythmicReview(list, opts(), rhythm({ reviewedDates: { 'note-2': ['2026-12-19'] } }));
    const never = selectRhythmicReview(list, opts(), rhythm());
    expect(onlyToday).toEqual(never);
  });

  it('坏数据与空候选不崩：非法日期被忽略，空候选返回空数组', () => {
    const list = candidates(20);
    const sanitized = selectRhythmicReview(
      list,
      opts(),
      rhythm({ reviewedDates: { 'note-1': ['not-a-date', '2026-02-30x'] } }),
    );
    expect(sanitized).toHaveLength(5);
    expect(selectRhythmicReview([], opts(), rhythm())).toEqual([]);
  });
});
