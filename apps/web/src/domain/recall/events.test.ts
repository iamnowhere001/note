import { describe, expect, it } from 'vitest';
import {
  appendRecallEvent,
  clearRecallEvents,
  countRecall,
  filterRecallEvents,
  makeRecallEvent,
  MAX_RECALL_EVENTS,
  normalizeRecallEvent,
  readRecallEvents,
  RECALL_EVENTS_KEY,
  type RecallEvent,
  type RecallStorage,
} from './events.ts';

function fakeStorage(): RecallStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

const JAN_1 = new Date(2026, 0, 1, 9, 0, 0).getTime();

describe('回看事件账本（ADR-0039 / R2）', () => {
  it('只接受白名单类型、合法本地日期与有限时间戳，其余丢弃', () => {
    expect(normalizeRecallEvent({ type: 'review_seen', date: '2026-01-01', at: JAN_1 })).toEqual({
      type: 'review_seen',
      date: '2026-01-01',
      at: JAN_1,
    });
    expect(normalizeRecallEvent({ type: 'unknown', date: '2026-01-01', at: JAN_1 })).toBeNull();
    expect(normalizeRecallEvent({ type: 'review_seen', date: '2026-02-30', at: JAN_1 })).toBeNull();
    expect(normalizeRecallEvent({ type: 'review_seen', date: '2026-01-01', at: Number.NaN })).toBeNull();
    expect(normalizeRecallEvent(null)).toBeNull();
    expect(normalizeRecallEvent([])).toBeNull();
  });

  it('meta 只保留有限的标量并限制条目数与文本长度；noteId 限制长度', () => {
    const event = normalizeRecallEvent({
      type: 'walk_done',
      date: '2026-01-01',
      at: JAN_1,
      noteId: 'n'.repeat(200),
      meta: { steps: 4, mode: 'trace', ok: true, bad: { x: 1 }, long: '长'.repeat(200) },
    });
    expect(event?.noteId).toHaveLength(128);
    expect(event?.meta?.steps).toBe(4);
    expect(event?.meta?.mode).toBe('trace');
    expect(event?.meta?.ok).toBe(true);
    expect(event?.meta?.bad).toBeUndefined();
    expect(String(event?.meta?.long)).toHaveLength(80);
  });

  it('追加、读取并按上限丢最旧的；存储为空或损坏时安全降级', () => {
    const storage = fakeStorage();
    expect(readRecallEvents(storage)).toEqual([]);
    for (let i = 0; i < MAX_RECALL_EVENTS + 5; i += 1) {
      appendRecallEvent(makeRecallEvent('review_seen', JAN_1 + i * 1000, { noteId: `n${i}` }), storage);
    }
    const events = readRecallEvents(storage);
    expect(events).toHaveLength(MAX_RECALL_EVENTS);
    expect(events[0]?.noteId).toBe('n5');
    expect(events[events.length - 1]?.noteId).toBe(`n${MAX_RECALL_EVENTS + 4}`);

    storage.data.set(RECALL_EVENTS_KEY, '{not json');
    expect(readRecallEvents(storage)).toEqual([]);
    expect(readRecallEvents(null)).toEqual([]);
  });

  it('清空后回到零；清空不存在的键不报错', () => {
    const storage = fakeStorage();
    appendRecallEvent(makeRecallEvent('review_reply', JAN_1), storage);
    expect(readRecallEvents(storage)).toHaveLength(1);
    clearRecallEvents(storage);
    expect(readRecallEvents(storage)).toEqual([]);
    clearRecallEvents(storage);
  });

  it('按时间戳区间筛选（since 含、until 不含）', () => {
    const events: RecallEvent[] = [
      makeRecallEvent('review_seen', JAN_1),
      makeRecallEvent('review_seen', JAN_1 + 60_000, { noteId: 'a' }),
      makeRecallEvent('walk_done', JAN_1 + 120_000, { meta: { steps: 3, mode: 'trace' } }),
    ];
    expect(filterRecallEvents(events, JAN_1 + 60_000).map((e) => e.type)).toEqual(['review_seen', 'walk_done']);
    expect(filterRecallEvents(events, undefined, JAN_1 + 60_000)).toHaveLength(1);
    expect(filterRecallEvents(events)).toHaveLength(3);
  });

  it('聚合各类动作次数、漫步步数、被看过笔记去重与活跃天数', () => {
    const events: RecallEvent[] = [
      makeRecallEvent('review_seen', JAN_1, { noteId: 'a' }),
      makeRecallEvent('review_seen', JAN_1 + 1000, { noteId: 'a' }),
      makeRecallEvent('review_seen', JAN_1 + 2000, { noteId: 'b' }),
      makeRecallEvent('review_skip', JAN_1 + 3000, { noteId: 'c' }),
      makeRecallEvent('review_reply', JAN_1 + 4000, { noteId: 'b' }),
      makeRecallEvent('walk_done', JAN_1 + 5000, { meta: { steps: 4, mode: 'trace' } }),
      makeRecallEvent('walk_done', JAN_1 + 6000, { meta: { steps: 2, mode: 'drift' } }),
      makeRecallEvent('lesson_practice', new Date(2026, 0, 2, 10, 0, 0).getTime(), { meta: { lessonId: 'L1' } }),
      makeRecallEvent('map_start_walk', JAN_1 + 7000, { noteId: 'a' }),
      makeRecallEvent('desk_open', new Date(2026, 0, 3, 10, 0, 0).getTime(), { noteId: 'a' }),
      makeRecallEvent('desk_reply', new Date(2026, 0, 3, 10, 5, 0).getTime(), { noteId: 'b' }),
      makeRecallEvent('desk_open', new Date(2026, 0, 3, 11, 0, 0).getTime(), { noteId: 'b' }),
    ];
    expect(countRecall(events)).toEqual({
      reviewSeen: 3,
      reviewSkip: 1,
      reviewReply: 1,
      walkDone: 2,
      walkSteps: 6,
      mapStartWalk: 1,
      lessonPractice: 1,
      deskOpen: 2,
      deskReply: 1,
      reviewedNotes: 2,
      activeDays: 2,
    });
    expect(countRecall([])).toEqual({
      reviewSeen: 0,
      reviewSkip: 0,
      reviewReply: 0,
      walkDone: 0,
      walkSteps: 0,
      mapStartWalk: 0,
      lessonPractice: 0,
      deskOpen: 0,
      deskReply: 0,
      reviewedNotes: 0,
      activeDays: 0,
    });
  });

  it('首页旧笺的读一读 / 写一句计自己的数，但不算回顾天数与看过的笔记', () => {
    const events: RecallEvent[] = [
      makeRecallEvent('desk_open', new Date(2026, 0, 5, 10, 0, 0).getTime(), { noteId: 'a' }),
      makeRecallEvent('desk_reply', new Date(2026, 0, 5, 10, 1, 0).getTime(), { noteId: 'a' }),
    ];
    const counts = countRecall(events);
    expect(counts.deskOpen).toBe(1);
    expect(counts.deskReply).toBe(1);
    expect(counts.activeDays).toBe(0);
    expect(counts.reviewedNotes).toBe(0);
    expect(counts.reviewSeen).toBe(0);
    expect(normalizeRecallEvent(events[0])).toEqual(events[0]);
  });

  it('makeRecallEvent 用 at 的本地日期生成 date，并省略空的可选字段', () => {
    const event = makeRecallEvent('review_skip', new Date(2026, 11, 24, 23, 59, 0).getTime(), { noteId: 'x' });
    expect(event.date).toBe('2026-12-24');
    expect(event.noteId).toBe('x');
    expect('meta' in event).toBe(false);
  });
});
