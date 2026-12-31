import { describe, expect, it } from 'vitest';
import {
  DAILY_ANSWERED_KEY,
  INBOX_LIMIT,
  dailyQuestionId,
  isDailyAnswered,
  markDailyAnswered,
  questionInboxView,
} from './questionInbox.ts';
import type { RecallQuestion } from './questions.ts';

function q(over: Partial<RecallQuestion> & Pick<RecallQuestion, 'id' | 'text'>): RecallQuestion {
  return {
    noteId: 'n1',
    source: 'memo',
    createdAt: 100,
    answeredAt: null,
    ...over,
  };
}

const BASE = { now: 1_000, date: '2026-12-30', llmEnabled: true, dailyAnswered: false } as const;

describe('问句信箱合成（M173-06）', () => {
  it('今日一问排最前，其余未答按时间倒序；已回应的不进信箱', () => {
    const ledger = [
      q({ id: 'memo:n1:a', text: '卡里早一点的问题？', createdAt: 100 }),
      q({ id: 'memo:n2:b', text: '卡里晚一点的问题？', createdAt: 300 }),
      q({ id: 'anno:n3:c', text: '批注里的一问吗？', source: 'annotation', createdAt: 200 }),
      q({ id: 'week:2026-12-21:d', text: '周记里的一问吗？', source: 'weekly', createdAt: 250 }),
      q({ id: 'memo:n4:e', text: '已经回应过的问题？', createdAt: 400, answeredAt: 500 }),
    ];
    const view = questionInboxView({ ...BASE, ledger, dailyQuestion: '今天哪一刻让你停下来？' });
    expect(view.items.map((it) => it.source)).toEqual(['daily', 'memo', 'weekly', 'annotation', 'memo']);
    expect(view.items[0]).toMatchObject({
      id: dailyQuestionId('2026-12-30'),
      source: 'daily',
      text: '今天哪一刻让你停下来？',
      noteId: null,
    });
    expect(view.items.map((it) => it.text)).toEqual([
      '今天哪一刻让你停下来？',
      '卡里晚一点的问题？',
      '周记里的一问吗？',
      '批注里的一问吗？',
      '卡里早一点的问题？',
    ]);
    expect(view.openCount).toBe(5);
  });

  it('总开关关闭只留卡里与今日一问；今日一问为空或当天已答时不出', () => {
    const ledger = [
      q({ id: 'memo:n1:a', text: '卡里的一问吗？', createdAt: 100 }),
      q({ id: 'anno:n2:b', text: '批注的一问吗？', source: 'annotation', createdAt: 200 }),
      q({ id: 'week:2026-12-21:c', text: '周记的一问吗？', source: 'weekly', createdAt: 300 }),
    ];
    const off = questionInboxView({ ...BASE, ledger, llmEnabled: false, dailyQuestion: '今日一问吗？' });
    expect(off.items.map((it) => it.source)).toEqual(['daily', 'memo']);
    expect(off.openCount).toBe(2);
    const answered = questionInboxView({ ...BASE, ledger, dailyAnswered: true, dailyQuestion: '今日一问吗？' });
    expect(answered.items.some((it) => it.source === 'daily')).toBe(false);
    expect(answered.openCount).toBe(3);
    const blank = questionInboxView({ ...BASE, ledger: [], dailyQuestion: '   ' });
    expect(blank.items).toEqual([]);
    expect(blank.openCount).toBe(0);
  });

  it('同文去重：今日一问与台账重复只留今日一问；台账同文保留较新一条', () => {
    const ledger = [
      q({ id: 'memo:n1:a', text: '今天哪一刻让你停下来？', createdAt: 100 }),
      q({ id: 'memo:n2:b', text: '同一个问题吗？', createdAt: 200 }),
      q({ id: 'memo:n3:c', text: ' 同一个问题吗？ ', createdAt: 300 }),
    ];
    const view = questionInboxView({ ...BASE, ledger, dailyQuestion: '今天哪一刻让你停下来？' });
    expect(view.items.map((it) => [it.id, it.source])).toEqual([
      [dailyQuestionId('2026-12-30'), 'daily'],
      ['memo:n3:c', 'memo'],
    ]);
    expect(view.openCount).toBe(2);
  });

  it('超过上限只展示最新的一批，openCount 仍是去重后的真实未答总数', () => {
    const ledger = Array.from({ length: INBOX_LIMIT + 5 }, (_, i) =>
      q({ id: `memo:n${i}`, text: `第 ${i} 个问题吗？`, createdAt: i }),
    );
    const view = questionInboxView({ ...BASE, ledger, dailyQuestion: '今日一问吗？' });
    expect(view.items).toHaveLength(INBOX_LIMIT);
    expect(view.openCount).toBe(INBOX_LIMIT + 6);
    expect(view.items[0]?.source).toBe('daily');
    expect(view.items[1]?.text).toBe(`第 ${INBOX_LIMIT + 4} 个问题吗？`);
  });

  it('今日已答只认当天日期：写入后当天为真、隔天为假；存储异常静默兜底', () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    };
    expect(isDailyAnswered('2026-12-30', storage)).toBe(false);
    markDailyAnswered('2026-12-30', storage);
    expect(data.get(DAILY_ANSWERED_KEY)).toBe('2026-12-30');
    expect(isDailyAnswered('2026-12-30', storage)).toBe(true);
    expect(isDailyAnswered('2026-12-31', storage)).toBe(false);
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
    };
    expect(isDailyAnswered('2026-12-30', broken)).toBe(false);
    expect(() => markDailyAnswered('2026-12-30', broken)).not.toThrow();
    expect(isDailyAnswered('2026-12-30', null)).toBe(false);
    expect(() => markDailyAnswered('2026-12-30', null)).not.toThrow();
  });
});
