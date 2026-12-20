import { beforeEach, describe, expect, it } from 'vitest';
import { cachedEmbed, clearRelatedCache, findRelated, getRelatedPool, setRelatedPool, RELATED_CACHE_LIMIT } from './related.ts';

const note = (id: string, content: string, createdAt = 1_000, deletedAt: number | null = null) => ({ id, content, createdAt, deletedAt });

describe('卡片联想的 Web 缓存与卡片池（M7-01）', () => {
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
    for (let i = 0; i < RELATED_CACHE_LIMIT; i += 1) cachedEmbed(`卡片-${i}`);
    const after = cachedEmbed('番茄炒蛋');
    expect(after).not.toBe(b);
  });

  it('卡片池可写入与读取；findRelated 从池中找出相关卡片并排除回收站与自身', () => {
    const t = note('t', '周末去江边骑行，测试公路车的变速器');
    const pool = [t, note('b', '公路车变速器调校笔记', 2_000), note('x', '公路车变速器已删', 3_000, 10), note('f', '番茄炒蛋')];
    setRelatedPool(pool);
    expect(getRelatedPool()).toBe(pool);
    const hits = findRelated(t, getRelatedPool());
    expect(hits.map((h) => h.id)).toEqual(['b']);
  });
});
