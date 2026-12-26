import { describe, expect, it, vi } from 'vitest';
import type { PrefStorage } from '../prefs/localPref.ts';
import {
  LLM_USAGE_DAY_WINDOW,
  LLM_USAGE_LEDGER_KEY,
  emptyUsageLedger,
  readUsageLedger,
  recordLlmUsage,
  resetUsageLedger,
  subscribeLlmUsage,
  usageDayRows,
  usageDayKey,
  usageMonthKey,
  usageTaskRows,
} from './usageLedger.ts';

function memStorage(initial: Record<string, string> = {}): PrefStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date(2026, 11, 26, 10, 0, 0).getTime();

describe('本机用量账本（M104-04）：每次真实运行记一次，有 usage 才累加 tokens', () => {
  it('按总 tokens 或输入 + 输出累加；没有 usage 只记次数并计 missing；调试进调试桶', () => {
    const s = memStorage();
    recordLlmUsage({ taskId: 'annotation.single', usage: { totalTokens: 120 } }, s, NOW);
    recordLlmUsage({ taskId: 'annotation.single', usage: { promptTokens: 30, completionTokens: 20 } }, s, NOW);
    recordLlmUsage({ taskId: 'map.insight' }, s, NOW);
    recordLlmUsage({ taskId: 'annotation.single', debug: true, usage: { totalTokens: 8 } }, s, NOW);

    const ledger = readUsageLedger(s, NOW);
    expect(ledger.month).toBe('2026-12');
    expect(ledger.total).toEqual({ runs: 4, tokens: 178, missing: 1 });
    expect(ledger.tasks).toEqual({
      'annotation.single': { runs: 2, tokens: 170, missing: 0 },
      'map.insight': { runs: 1, tokens: 0, missing: 1 },
      debug: { runs: 1, tokens: 8, missing: 0 },
    });
    expect(ledger.days[usageDayKey(NOW)]).toEqual({ runs: 4, tokens: 178 });
    expect(usageTaskRows(ledger).map((row) => row.bucket)).toEqual(['annotation.single', 'debug', 'map.insight']);
    expect(usageDayRows(ledger)).toEqual([{ date: '2026-12-26', runs: 4, tokens: 178 }]);
  });

  it('只保留最近 30 天按天明细，跨月读取重置当月分布但保留近 30 天', () => {
    const s = memStorage();
    recordLlmUsage({ taskId: 'annotation.weekly', usage: { totalTokens: 10 } }, s, NOW - 40 * DAY);
    recordLlmUsage({ taskId: 'annotation.weekly', usage: { totalTokens: 20 } }, s, NOW - (LLM_USAGE_DAY_WINDOW - 1) * DAY);
    recordLlmUsage({ taskId: 'annotation.weekly', usage: { totalTokens: 30 } }, s, NOW);
    const ledger = readUsageLedger(s, NOW);
    expect(Object.keys(ledger.days)).toHaveLength(2);
    expect(usageDayRows(ledger).map((row) => row.tokens)).toEqual([20, 30]);

    const nextMonth = new Date(2027, 0, 2, 9, 0, 0).getTime();
    const rolled = readUsageLedger(s, nextMonth);
    expect(rolled.month).toBe(usageMonthKey(nextMonth));
    expect(rolled.total).toEqual({ runs: 0, tokens: 0, missing: 0 });
    expect(rolled.tasks).toEqual({});
    expect(Object.keys(rolled.days).length).toBeGreaterThan(0);
  });

  it('重置清空账本；缺省 / 损坏 JSON / 损坏结构回退空账本；存储大小小于 2KB', () => {
    expect(readUsageLedger(memStorage(), NOW)).toEqual(emptyUsageLedger(NOW));
    expect(readUsageLedger(memStorage({ [LLM_USAGE_LEDGER_KEY]: '{bad' }), NOW)).toEqual(emptyUsageLedger(NOW));
    expect(readUsageLedger(memStorage({ [LLM_USAGE_LEDGER_KEY]: JSON.stringify({ v: 2, m: '2026-12' }) }), NOW)).toEqual(
      emptyUsageLedger(NOW),
    );
    expect(readUsageLedger(null, NOW)).toEqual(emptyUsageLedger(NOW));

    const s = memStorage();
    for (let i = 0; i < LLM_USAGE_DAY_WINDOW; i += 1) {
      recordLlmUsage({ taskId: 'annotation.single', usage: { totalTokens: 1234 } }, s, NOW - i * DAY);
      recordLlmUsage({ taskId: 'annotation.pair', usage: { totalTokens: 1234 } }, s, NOW - i * DAY);
      recordLlmUsage({ taskId: 'annotation.weekly', usage: { totalTokens: 1234 } }, s, NOW - i * DAY);
      recordLlmUsage({ taskId: 'map.insight', usage: { totalTokens: 1234 } }, s, NOW - i * DAY);
      recordLlmUsage({ taskId: 'annotation.single', debug: true, usage: { totalTokens: 1234 } }, s, NOW - i * DAY);
    }
    const raw = s.data.get(LLM_USAGE_LEDGER_KEY) ?? '';
    expect(new TextEncoder().encode(raw).length).toBeLessThan(2048);

    const reset = resetUsageLedger(s, NOW);
    expect(reset).toEqual(emptyUsageLedger(NOW));
    expect(s.data.has(LLM_USAGE_LEDGER_KEY)).toBe(false);
  });

  it('存储不可用不抛出；写入与重置都会通知订阅者，退订后不再通知', () => {
    const broken: PrefStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    expect(() => recordLlmUsage({ taskId: 'annotation.single', usage: { totalTokens: 3 } }, broken, NOW)).not.toThrow();
    expect(() => resetUsageLedger(broken, NOW)).not.toThrow();

    const listener = vi.fn();
    const off = subscribeLlmUsage(listener);
    recordLlmUsage({ taskId: 'annotation.single' }, memStorage(), NOW);
    expect(listener).toHaveBeenCalledTimes(1);
    off();
    resetUsageLedger(memStorage(), NOW);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});