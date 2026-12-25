import { describe, expect, it } from 'vitest';
import { SMART_COPY, SMART_DEMO_CARDS, SMART_DEMO_SAMPLES, smartSimilarityLabel, smartSimilarityWidth } from './smartCopy.ts';

describe('设置 · 智能（本机能力）文案与展示刻度', () => {
  it('相似度接收校准后的 0–100 刻度：四舍五入、封顶 100、非法值归 0，极小正值保留可见条宽', () => {
    expect(smartSimilarityLabel(28)).toBe('相近 28%');
    expect(smartSimilarityLabel(87.5)).toBe('相近 88%');
    expect(smartSimilarityLabel(140)).toBe('相近 100%');
    expect(smartSimilarityLabel(-0.2)).toBe('相近 0%');
    expect(smartSimilarityLabel(Number.NaN)).toBe('相近 0%');
    expect(smartSimilarityWidth(0)).toBe(0);
    expect(smartSimilarityWidth(1)).toBe(6);
    expect(smartSimilarityWidth(50)).toBe(50);
    expect(smartSimilarityWidth(100)).toBe(100);
  });

  it('示例卡与主题示例一一对应，「不联网」在智能页文案里不反复堆砌', () => {
    expect(SMART_DEMO_SAMPLES.map((s) => s.id)).toEqual(['reading', 'product', 'life']);
    expect(SMART_DEMO_CARDS.length).toBeGreaterThanOrEqual(5);
    const allText = JSON.stringify(SMART_COPY);
    expect(allText.split('不联网').length - 1).toBeLessThanOrEqual(1);
  });
});
