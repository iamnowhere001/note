import { describe, expect, it } from 'vitest';
import {
  DEFAULT_REMIND_AT,
  DEFAULT_REVIEW_PREFS,
  bumpReviewSalt,
  markReviewReminded,
  normalizeReviewPrefs,
  parseRemindAt,
  readReviewPrefs,
  readReviewSalt,
  reviewReminderDue,
  setReviewReminder,
  subscribeReviewPrefs,
  wasReviewReminded,
  writeReviewPrefs,
  type PrefsStorage,
  withScopeTag,
} from './reviewPrefs.ts';

function memStorage(initial: Record<string, string> = {}): PrefsStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

describe('回顾偏好与本地盐值（ADR-0009）', () => {
  it('写入偏好会通知订阅者（设置弹窗修改后，已挂载的回顾页可立即刷新）', () => {
    const storage = memStorage();
    let hits = 0;
    const off = subscribeReviewPrefs(() => {
      hits += 1;
    });
    writeReviewPrefs({ ...DEFAULT_REVIEW_PREFS, count: 7 }, storage);
    expect(readReviewPrefs(storage).count).toBe(7);
    off();
    writeReviewPrefs({ ...DEFAULT_REVIEW_PREFS, count: 3 }, storage);
    expect(hits).toBe(1);
  });

  it('缺省与损坏数据回退默认值：数量 5、最短 7 天、无范围、无提醒', () => {
    expect(readReviewPrefs(memStorage())).toEqual(DEFAULT_REVIEW_PREFS);
    expect(readReviewPrefs(memStorage({ 'note.review.prefs': '{bad json' }))).toEqual(DEFAULT_REVIEW_PREFS);
    expect(normalizeReviewPrefs({ scopeTag: '', count: 4, minAgeDays: 14, remindAt: '25:00' })).toEqual(DEFAULT_REVIEW_PREFS);
    expect(normalizeReviewPrefs({ scopeTag: '读书', count: 7, minAgeDays: 30, remindAt: '21:05' })).toEqual({
      scopeTag: '读书',
      count: 7,
      minAgeDays: 30,
      remindAt: '21:05',
      rhythm: true,
    });
  });

  it('偏好写回后可读，非法值写回时被规范化', () => {
    const s = memStorage();
    writeReviewPrefs({ scopeTag: '工作/产品', count: 3, minAgeDays: 3, remindAt: '09:30', rhythm: true }, s);
    expect(readReviewPrefs(s)).toEqual({ scopeTag: '工作/产品', count: 3, minAgeDays: 3, remindAt: '09:30', rhythm: true });
    writeReviewPrefs({ scopeTag: null, count: 9 as unknown as 5, minAgeDays: 7, remindAt: 'bad', rhythm: true }, s);
    expect(readReviewPrefs(s)).toEqual({ scopeTag: null, count: 5, minAgeDays: 7, remindAt: null, rhythm: true });
  });

  it('「换一批」盐值按日期独立递增，非法存储归零', () => {
    const s = memStorage();
    expect(readReviewSalt('2026-12-19', s)).toBe(0);
    expect(bumpReviewSalt('2026-12-19', s)).toBe(1);
    expect(bumpReviewSalt('2026-12-19', s)).toBe(2);
    expect(readReviewSalt('2026-12-19', s)).toBe(2);
    expect(readReviewSalt('2026-12-20', s)).toBe(0);
    expect(readReviewSalt('2026-12-20', memStorage({ 'note.review.salt.2026-12-20': '-3' }))).toBe(0);
  });

  it('提醒时间解析：合法 HH:MM 通过，其余为关闭', () => {
    expect(parseRemindAt('09:05')).toEqual({ hour: 9, minute: 5 });
    expect(parseRemindAt('23:59')).toEqual({ hour: 23, minute: 59 });
    expect(parseRemindAt('24:00')).toBeNull();
    expect(parseRemindAt('9:05')).toBeNull();
    expect(parseRemindAt(null)).toBeNull();
  });

  it('提醒开关：开启补默认时刻并保留已有时间，关闭清空时间且其余偏好不变', () => {
    const base = { scopeTag: '读书', count: 7 as const, minAgeDays: 30 as const, remindAt: null, rhythm: true };
    expect(setReviewReminder(base, true)).toEqual({ ...base, remindAt: DEFAULT_REMIND_AT });
    expect(setReviewReminder({ ...base, remindAt: '08:15' }, true)).toEqual({ ...base, remindAt: '08:15' });
    expect(setReviewReminder({ ...base, remindAt: '08:15' }, false)).toEqual(base);
  });

  it('提醒到期：未设置/未到点不触发，到点后触发，当天去重、次日重新触发', () => {
    const s = memStorage();
    const prefs = { ...DEFAULT_REVIEW_PREFS, remindAt: '21:00' };
    const before = new Date(2026, 11, 19, 20, 59, 0).getTime();
    const due = new Date(2026, 11, 19, 21, 0, 0).getTime();
    const nextDay = new Date(2026, 11, 20, 21, 1, 0).getTime();
    expect(reviewReminderDue(due, DEFAULT_REVIEW_PREFS, s)).toBe(false);
    expect(reviewReminderDue(before, prefs, s)).toBe(false);
    expect(reviewReminderDue(due, prefs, s)).toBe(true);
    markReviewReminded('2026-12-19', s);
    expect(wasReviewReminded('2026-12-19', s)).toBe(true);
    expect(reviewReminderDue(due, prefs, s)).toBe(false);
    expect(reviewReminderDue(nextDay, prefs, s)).toBe(true);
  });

  it('把标签设为回顾范围（R7）：写入清理后的 key，空值清回全部，其余偏好不变', () => {
    const base = { ...DEFAULT_REVIEW_PREFS, count: 7 as const, minAgeDays: 30 as const };
    expect(withScopeTag(base, ' 读书 ').scopeTag).toBe('读书');
    expect(withScopeTag(base, ' 读书 ').count).toBe(7);
    expect(withScopeTag(base, '')).toEqual(base);
    expect(withScopeTag(base, '   ').scopeTag).toBeNull();
    expect(withScopeTag(base, null)).toEqual(base);
  });
});
