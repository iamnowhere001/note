import { beforeEach, describe, expect, it } from 'vitest';
import {
  cachedEmbed,
  clearRelatedCache,
  findRelated,
  findRelatedMatches,
  getRelatedPool,
  RELATED_CACHE_LIMIT,
  RELATED_DIALOG_LIMIT,
  relatedPercent,
  setRelatedPool,
  sharedTagKeys,
} from './related.ts';

const note = (id: string, content: string, createdAt = 1_000, deletedAt: number | null = null) => ({ id, content, createdAt, deletedAt });

describe('笔记联想的 Web 缓存与笔记池（M7-01）', () => {
  beforeEach(() => {
    clearRelatedCache();
    setRelatedPool([]);
  });

  it('同一段正文的向量只算一次并复用；清空缓存后重新计算；超过上限整体清空', () => {
    const a = cachedEmbed('番茄炒蛋');
    expect(cachedEmbed('番茄炒蛋')).toBe(a);
    clearRelatedCache();
    const b = cachedEmbed('番茄炒蛋');
    expect(b).not.toBe(a);
    expect(Array.from(b)).toEqual(Array.from(a));
    for (let i = 0; i < RELATED_CACHE_LIMIT; i += 1) cachedEmbed(`笔记-${i}`);
    const after = cachedEmbed('番茄炒蛋');
    expect(after).not.toBe(b);
  });

  it('笔记池可写入与读取；findRelated 从池中找出相关笔记并排除回收站与自身', () => {
    const t = note('t', '周末去江边骑行，测试公路车的变速器');
    const pool = [t, note('b', '公路车变速器调校笔记', 2_000), note('x', '公路车变速器已删', 3_000, 10), note('f', '番茄炒蛋')];
    setRelatedPool(pool);
    expect(getRelatedPool()).toBe(pool);
    const hits = findRelated(t, getRelatedPool());
    expect(hits.map((h) => h.id)).toEqual(['b']);
  });

  it('弹窗用联想：默认最多 8 条，带相关度百分比与共同标签，保持相似度降序', () => {
    const target = note('t', '#读书 卡片笔记写作法：记下来只是开始，愿意回头看才算数', 1_000);
    const near = note('near', '#读书 卡片笔记写作法 回顾笔记', 2_000);
    const other = note('other', '#读书 卡片笔记写作法 读后感', 9_000);
    const matches = findRelatedMatches(target, [target, near, other]);
    expect(matches.map((m) => m.id).sort()).toEqual(['near', 'other']);
    expect(matches[0]?.percent).toBe(relatedPercent(matches[0]?.score ?? 0));
    expect(matches[0]?.sharedTags).toEqual(['读书']);
    expect(matches.find((m) => m.id === 'other')?.sharedTags).toEqual(['读书']);

    const bulk = Array.from({ length: 10 }, (_, i) => note(`n${i}`, '#读书 卡片笔记写作法 回顾笔记', 2_000 + i));
    const limited = findRelatedMatches(target, [target, ...bulk]);
    expect(limited).toHaveLength(RELATED_DIALOG_LIMIT);
    expect(limited[0]?.id).toBe('n9');
  });

  it('共同标签按 key 去重保序、忽略大小写与全角；没有共同标签为空', () => {
    expect(sharedTagKeys('#Reading #复盘 正文', '#reading #复盘 #阅读')).toEqual(['reading', '复盘']);
    expect(sharedTagKeys('没有标签', '#读书 正文')).toEqual([]);
  });

  it('相关度百分比把 0.12–0.78 词面余弦映射到 18–96 展示刻度，单调且非法值收拢', () => {
    expect(relatedPercent(0.12)).toBe(18);
    expect(relatedPercent(0.78)).toBe(96);
    expect(relatedPercent(1)).toBe(100);
    expect(relatedPercent(0.5)).toBeGreaterThan(relatedPercent(0.2));
    expect(relatedPercent(-1)).toBe(0);
    expect(relatedPercent(0)).toBe(0);
    expect(relatedPercent(Number.NaN)).toBe(0);
    expect(relatedPercent(2)).toBe(100);
  });

  it('弹窗用联想同时给出共同词组线索，让没有共同标签的结果也能解释来源', () => {
    const target = note('t', '周末去东湖绿道骑车，风很舒服');
    const near = note('near', '傍晚又去东湖绿道走了一圈', 2_000);
    const matches = findRelatedMatches(target, [near]);
    expect(matches).toHaveLength(1);
    expect(matches[0]!.sharedTags).toEqual([]);
    expect(matches[0]!.clues.some((c) => c.includes('东湖绿道'))).toBe(true);
  });
});
