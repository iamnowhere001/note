import { describe, expect, it } from 'vitest';
import {
  AI_ALERT_KEY,
  AI_GUIDE_KEY,
  AI_PRICE_KEY,
  AI_PRICE_MAX,
  readAiVisibilityPrefs,
  subscribeAiVisibilityPrefs,
  writeAiGuideDismissed,
  writeAiMonthlyRunsAlert,
  writeAiPricePerMillion,
  type AiVisibilityPrefs,
} from './aiVisibilityPrefs.ts';
import type { PrefStorage } from './localPref.ts';

function memStorage(initial: Record<string, string> = {}): PrefStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

describe('AI 可见性本机偏好（M175-01）', () => {
  it('默认全空：不估算、不提醒、引导未关闭', () => {
    expect(readAiVisibilityPrefs(memStorage())).toEqual({
      pricePerMillion: null,
      monthlyRunsAlert: null,
      guideDismissed: false,
    });
  });

  it('单价与提醒线写入后读回；空值清除键；越界收拢到上限', () => {
    const s = memStorage();
    writeAiPricePerMillion(2.5, s);
    writeAiMonthlyRunsAlert(30, s);
    expect(s.data.get(AI_PRICE_KEY)).toBe('2.5');
    expect(s.data.get(AI_ALERT_KEY)).toBe('30');
    expect(readAiVisibilityPrefs(s)).toEqual({ pricePerMillion: 2.5, monthlyRunsAlert: 30, guideDismissed: false });

    writeAiPricePerMillion(null, s);
    writeAiMonthlyRunsAlert(null, s);
    expect(s.data.has(AI_PRICE_KEY)).toBe(false);
    expect(s.data.has(AI_ALERT_KEY)).toBe(false);
    expect(readAiVisibilityPrefs(s).pricePerMillion).toBeNull();

    writeAiPricePerMillion(AI_PRICE_MAX * 10, s);
    expect(readAiVisibilityPrefs(s).pricePerMillion).toBe(AI_PRICE_MAX);
    writeAiMonthlyRunsAlert(12.8, s);
    expect(readAiVisibilityPrefs(s).monthlyRunsAlert).toBe(12);
  });

  it('坏值与非正数一律当作未填；存储异常不抛错', () => {
    const s = memStorage({ [AI_PRICE_KEY]: 'abc', [AI_ALERT_KEY]: '0' });
    expect(readAiVisibilityPrefs(s)).toMatchObject({ pricePerMillion: null, monthlyRunsAlert: null });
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
    expect(readAiVisibilityPrefs(broken)).toEqual({
      pricePerMillion: null,
      monthlyRunsAlert: null,
      guideDismissed: false,
    });
    expect(() => writeAiPricePerMillion(1, broken)).not.toThrow();
    expect(() => writeAiMonthlyRunsAlert(1, broken)).not.toThrow();
  });

  it('引导「知道了」写 on，并可清除恢复提示；任意写入都会通知订阅者', () => {
    const s = memStorage();
    let calls = 0;
    const off = subscribeAiVisibilityPrefs(() => {
      calls += 1;
    });
    writeAiGuideDismissed(true, s);
    expect(s.data.get(AI_GUIDE_KEY)).toBe('on');
    expect(readAiVisibilityPrefs(s).guideDismissed).toBe(true);
    writeAiGuideDismissed(false, s);
    expect(readAiVisibilityPrefs(s).guideDismissed).toBe(false);
    writeAiPricePerMillion(1, s);
    off();
    writeAiPricePerMillion(2, s);
    expect(calls).toBe(3);
  });

  it('读回对象类型稳定（不泄漏内部存储）', () => {
    const s = memStorage();
    const prefs: AiVisibilityPrefs = readAiVisibilityPrefs(s);
    expect(Object.keys(prefs).sort()).toEqual(['guideDismissed', 'monthlyRunsAlert', 'pricePerMillion']);
  });
});
