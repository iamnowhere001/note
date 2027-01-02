import { describe, expect, it } from 'vitest';
import { aiAlertText, aiCostText, aiMonthUsageText } from './aiVisibilityCopy.ts';

describe('AI 可见性文案（M175-01）', () => {
  it('本月用量一句话：0 次只写没有用量；有 tokens 带千分位；没有 tokens 只写次数', () => {
    expect(aiMonthUsageText(0, 0)).toBe('本月还没有用量');
    expect(aiMonthUsageText(3, 1234)).toBe('本月 3 次 · 约 1,234 tokens');
    expect(aiMonthUsageText(1200, 0)).toBe('本月 1,200 次');
    expect(aiMonthUsageText(3, 0)).toBe('本月 3 次');
  });

  it('估算金额：不足一分写「不到 ¥0.01」，一元以下两位小数，百元以上取整，空值不显示', () => {
    expect(aiCostText(null)).toBeNull();
    expect(aiCostText(0)).toBeNull();
    expect(aiCostText(0.004)).toBe('不到 ¥0.01');
    expect(aiCostText(0.42)).toBe('¥0.42');
    expect(aiCostText(2.4)).toBe('¥2.40');
    expect(aiCostText(1234.5)).toBe('¥1,235');
  });

  it('月用量软提醒：写出本月次数与提醒线，不阻断、不吓人', () => {
    expect(aiAlertText(12, 10)).toBe('本月已用 12 次，到了你设的提醒线（10 次）');
    expect(aiAlertText(1200, 1000)).toBe('本月已用 1,200 次，到了你设的提醒线（1,000 次）');
  });
});
