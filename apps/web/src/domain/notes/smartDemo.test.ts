import { describe, expect, it } from 'vitest';
import { SMART_DEMO_CARDS, SMART_DEMO_SAMPLES } from '../../design/settingsCopy.ts';
import { clearRelatedCache, findRelated } from './related.ts';

const pool = SMART_DEMO_CARDS.map(({ id, content, createdAt }) => ({ id, content, createdAt }));

function topHits(sampleId: string) {
  const sample = SMART_DEMO_SAMPLES.find((item) => item.id === sampleId)!;
  return findRelated({ id: 'demo-target', content: sample.text, createdAt: 0 }, pool);
}

describe('设置 · 本地智能示例（走真实本机联想引擎）', () => {
  it('每个示例句子都能想起对应主题的示例卡片，且结果稳定可复现', () => {
    expect(topHits('reading').map((hit) => hit.id)).toEqual(['demo-reading', 'demo-thought']);
    expect(topHits('product').map((hit) => hit.id)).toEqual(['demo-product']);
    expect(topHits('life').map((hit) => hit.id)).toEqual(['demo-life-east', 'demo-life-weekend']);
    for (const sample of SMART_DEMO_SAMPLES) {
      const first = topHits(sample.id);
      clearRelatedCache();
      expect(topHits(sample.id)).toEqual(first);
      expect(first.length).toBeGreaterThan(0);
      expect(first.every((hit) => hit.score >= 0.12)).toBe(true);
    }
  });

  it('示例结果不包含示例自身且按相似度降序', () => {
    for (const sample of SMART_DEMO_SAMPLES) {
      const hits = topHits(sample.id);
      expect(hits.some((hit) => hit.id === 'demo-target')).toBe(false);
      for (let i = 1; i < hits.length; i += 1) expect(hits[i - 1]!.score).toBeGreaterThanOrEqual(hits[i]!.score);
    }
  });

  it('「产品」示例只想起产品卡片（不与生活示例串味）', () => {
    expect(topHits('product').map((hit) => hit.id)).toEqual(['demo-product']);
  });
});
