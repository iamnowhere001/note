import { describe, expect, it } from 'vitest';
import { selectDailyReview } from '@note/core';
import { DEFAULT_REVIEW_PREFS, MAX_SEEN_DATES, readReviewedDates, readReviewPrefs, recordReviewed, writeReviewPrefs, type PrefsStorage } from './reviewPrefs.ts';
import { pickReviewIds } from './reviewRhythm.ts';

const NOW = new Date(2026, 11, 19, 20, 0, 0).getTime();
const DAY = 24 * 60 * 60 * 1000;

function memStorage(initial: Record<string, string> = {}): PrefsStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

function candidates(n: number): Array<{ id: string; createdAt: number }> {
  return Array.from({ length: n }, (_, i) => ({ id: `note-${i}`, createdAt: NOW - (i + 10) * DAY }));
}

const OPTS = { now: NOW, minAgeDays: 7, count: 5, userId: 'me@example.com', salt: 0, date: '2026-12-19' };

describe('回顾节律的 Web 装配（M7-02）', () => {
  it('偏好缺省开启节律；关闭后写回可读，损坏/非布尔值回退开启', () => {
    expect(readReviewPrefs(memStorage()).rhythm).toBe(true);
    const s = memStorage();
    writeReviewPrefs({ ...DEFAULT_REVIEW_PREFS, rhythm: false }, s);
    expect(readReviewPrefs(s).rhythm).toBe(false);
    expect(readReviewPrefs(memStorage({ 'note.review.prefs': '{"rhythm":"no"}' })).rhythm).toBe(true);
  });

  it('已回顾记录：同日去重、按日期升序、每条最多保留最近 8 个日期', () => {
    const s = memStorage();
    recordReviewed('2026-12-18', ['a', 'b'], s);
    recordReviewed('2026-12-18', ['a'], s);
    recordReviewed('2026-12-19', ['a'], s);
    expect(readReviewedDates(s)).toEqual({ a: ['2026-12-18', '2026-12-19'], b: ['2026-12-18'] });
    for (let d = 1; d <= 12; d += 1) recordReviewed(`2026-11-${String(d).padStart(2, '0')}`, ['a'], s);
    const dates = readReviewedDates(s).a!;
    expect(dates).toHaveLength(MAX_SEEN_DATES);
    expect(dates[dates.length - 1]).toBe('2026-12-19');
  });

  it('坏数据回退为空；非法日期不写入', () => {
    expect(readReviewedDates(memStorage({ 'note.review.seen': '{bad' }))).toEqual({});
    expect(readReviewedDates(memStorage({ 'note.review.seen': '[]' }))).toEqual({});
    expect(readReviewedDates(memStorage({ 'note.review.seen': '{"a":"2026-12-18","b":["bad","2026-02-30","2026-12-18"]}' })))
      .toEqual({ b: ['2026-12-18'] });
    const s = memStorage();
    recordReviewed('2026-02-30', ['a'], s);
    recordReviewed('2026-12-19', [], s);
    expect(readReviewedDates(s)).toEqual({});
  });

  it('节律关闭时与 M6 原算法完全一致', () => {
    const s = memStorage();
    recordReviewed('2026-12-18', ['note-0', 'note-1', 'note-2'], s);
    const list = candidates(60);
    expect(pickReviewIds(list, OPTS, { rhythm: false }, s)).toEqual(selectDailyReview(list, OPTS));
  });

  it('节律开启时：昨天看过的笔记让位，同一批数据当天重复调用结果一致', () => {
    const s = memStorage();
    const list = candidates(60);
    const first = pickReviewIds(list, OPTS, { rhythm: true }, s);
    recordReviewed('2026-12-18', first, s);
    // 今天再次进入：昨天的记录参与节律计算（同一份记录 → 同一结果）
    const afterRecord = pickReviewIds(list, OPTS, { rhythm: true }, s);
    expect(pickReviewIds(list, OPTS, { rhythm: true }, s)).toEqual(afterRecord);
    // 看过的笔记写进了记录，但当天记录不改变当天的选择
    recordReviewed('2026-12-19', afterRecord, s);
    expect(pickReviewIds(list, OPTS, { rhythm: true }, s)).toEqual(afterRecord);
  });

  it('节律开启时换一批（salt+1）结果变化', () => {
    const s = memStorage();
    const list = candidates(60);
    const base = pickReviewIds(list, OPTS, { rhythm: true }, s);
    const next = pickReviewIds(list, { ...OPTS, salt: 1 }, { rhythm: true }, s);
    expect(next).toHaveLength(5);
    expect(next).not.toEqual(base);
  });
});
