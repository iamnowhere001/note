import { describe, expect, it } from 'vitest';
import { parseAlertInput, parsePriceInput, summarizeUsage } from './usageSummary.ts';

describe('本月 AI 用量摘要与估算（M175-01）', () => {
  it('单价输入：空 / 0 / 负数 / 乱写都当未填，逗号与空格忽略，超过上限按上限', () => {
    expect(parsePriceInput('')).toBeNull();
    expect(parsePriceInput('  ')).toBeNull();
    expect(parsePriceInput('0')).toBeNull();
    expect(parsePriceInput('-3')).toBeNull();
    expect(parsePriceInput('abc')).toBeNull();
    expect(parsePriceInput('2')).toBe(2);
    expect(parsePriceInput(' 1,2.5 ')).toBe(12.5);
    expect(parsePriceInput('0.5')).toBe(0.5);
    expect(parsePriceInput('999999')).toBe(10000);
  });

  it('提醒线输入：只收正整数（向下取整），空 / 0 / 乱写当未设', () => {
    expect(parseAlertInput('')).toBeNull();
    expect(parseAlertInput('0')).toBeNull();
    expect(parseAlertInput('x')).toBeNull();
    expect(parseAlertInput('30')).toBe(30);
    expect(parseAlertInput('12.9')).toBe(12);
    expect(parseAlertInput('9999999')).toBe(100000);
  });

  it('估算金额 = tokens ÷ 1,000,000 × 自填单价；没填单价或没有 tokens 就不给金额', () => {
    const tally = { runs: 3, tokens: 1_200_000, missing: 1 };
    expect(summarizeUsage(tally, { pricePerMillion: 2, monthlyRunsAlert: null })).toMatchObject({
      runs: 3,
      tokens: 1_200_000,
      missing: 1,
      costYuan: 2.4,
      alertThreshold: null,
      alertHit: false,
    });
    expect(summarizeUsage(tally, { pricePerMillion: null, monthlyRunsAlert: null }).costYuan).toBeNull();
    expect(
      summarizeUsage({ runs: 3, tokens: 0, missing: 3 }, { pricePerMillion: 2, monthlyRunsAlert: null }).costYuan,
    ).toBeNull();
    expect(
      summarizeUsage({ runs: 0, tokens: 0, missing: 0 }, { pricePerMillion: 2, monthlyRunsAlert: 10 }),
    ).toMatchObject({
      costYuan: null,
      alertHit: false,
    });
  });

  it('月提醒线：达到即触发（边界 runs === 提醒线），未达到不触发', () => {
    const prefs = { pricePerMillion: null, monthlyRunsAlert: 5 };
    expect(summarizeUsage({ runs: 4, tokens: 0, missing: 0 }, prefs)).toMatchObject({
      alertHit: false,
      alertThreshold: 5,
    });
    expect(summarizeUsage({ runs: 5, tokens: 0, missing: 0 }, prefs)).toMatchObject({
      alertHit: true,
      alertThreshold: 5,
    });
    expect(summarizeUsage({ runs: 9, tokens: 0, missing: 0 }, prefs).alertHit).toBe(true);
  });

  it('负数 / 非有限值一律按 0 处理，不算出负花费', () => {
    const summary = summarizeUsage(
      { runs: -1, tokens: -100, missing: Number.NaN },
      { pricePerMillion: 2, monthlyRunsAlert: -3 },
    );
    expect(summary).toMatchObject({
      runs: 0,
      tokens: 0,
      missing: 0,
      costYuan: null,
      alertThreshold: null,
      alertHit: false,
    });
  });
});
