import { describe, expect, it } from 'vitest';
import { RELATED_DIM, cosineSimilarity, embedText, relatedNotes, type RelatedCandidate } from './related.ts';

const note = (id: string, content: string, createdAt = 1_000, deletedAt: number | null = null): RelatedCandidate => ({
  id,
  content,
  createdAt,
  deletedAt,
});

describe('卡片联想：本地特征向量与相关排序（M7-01）', () => {
  it('向量定长且已归一化：相同文字余弦为 1，不同文字在 -1..1 之间，结果可复现', () => {
    const a = embedText('今天读了《人类简史》，#读书 认知革命很有意思');
    const b = embedText('今天读了《人类简史》，#读书 认知革命很有意思');
    expect(a).toHaveLength(RELATED_DIM);
    expect(cosineSimilarity(a, b)).toBeCloseTo(1, 6);
    let norm = 0;
    for (const v of a) norm += v * v;
    expect(norm).toBeCloseTo(1, 5);
    const c = embedText('明天去超市买牛奶和鸡蛋');
    const sim = cosineSimilarity(a, c);
    expect(sim).toBeGreaterThanOrEqual(-1);
    expect(sim).toBeLessThanOrEqual(1);
    expect(Array.from(embedText('今天读了《人类简史》'))).toEqual(Array.from(embedText('今天读了《人类简史》')));
  });

  it('空文本或纯符号/链接没有特征：零向量不联想任何人', () => {
    expect(Array.from(embedText('   ！？… \n'))).toEqual(new Array(RELATED_DIM).fill(0));
    expect(Array.from(embedText('https://example.com/a/b?c=1'))).toEqual(new Array(RELATED_DIM).fill(0));
    expect(relatedNotes(note('t', '   '), [note('a', '有内容的卡片')])).toEqual([]);
  });

  it('共享词与短语的卡片排在最前，无关卡片不进结果', () => {
    const target = note('t', '周末去江边骑行，顺便测试新买的公路车变速器');
    const bike = note('b', '公路车的变速器需要定期调校，尤其是后拨', 2_000);
    const food = note('f', '今天做了番茄炒蛋和紫菜汤', 3_000);
    const hits = relatedNotes(target, [food, bike]);
    expect(hits.map((h) => h.id)).toEqual(['b']);
    expect(hits[0]?.score ?? 0).toBeGreaterThan(0.12);
  });

  it('规范化处理：全半角、大小写、换行与标点差异不影响相似度判断', () => {
    const target = note('t', 'ＡＰＩ Token 的限流窗口是 60 秒');
    const same = note('s', 'api   token，换行\n限流窗口 60 秒');
    const hits = relatedNotes(target, [same]);
    expect(hits.map((h) => h.id)).toEqual(['s']);
    expect(hits[0]?.score ?? 0).toBeGreaterThan(0.5);
  });

  it('排除自己、回收站卡片与 excludeIds，并遵守 limit 与 minScore', () => {
    const target = note('t', '阅读《人类简史》的认知革命章节');
    const c1 = note('c1', '认知革命让智人开始讲故事', 300);
    const c2 = note('c2', '《人类简史》读后感：认知革命', 200);
    const c3 = note('c3', '认知革命与共同想象', 100);
    const trashed = note('x', '认知革命 已删除的副本', 999, 5);
    const hits = relatedNotes(target, [target, trashed, c1, c2, c3], { limit: 2 });
    expect(hits).toHaveLength(2);
    expect(hits.map((h) => h.id)).toEqual(['c2', 'c3']);
    expect(hits.every((h) => h.id !== 't' && h.id !== 'x')).toBe(true);
    expect(relatedNotes(target, [c1], { excludeIds: ['c1'] })).toEqual([]);
    expect(relatedNotes(target, [c1], { minScore: 0.9999 })).toEqual([]);
    expect(relatedNotes(target, [c1], { limit: 0 })).toEqual([]);
  });

  it('排序稳定可复现：同分时按 createdAt 降序、id 升序，与候选输入顺序无关', () => {
    const target = note('t', '番茄炒蛋');
    const a = note('a', '番茄炒蛋', 100);
    const b = note('b', '番茄炒蛋', 200);
    const c = note('c', '番茄炒蛋', 200);
    const h1 = relatedNotes(target, [a, b, c]);
    const h2 = relatedNotes(target, [c, a, b]);
    expect(h1.map((h) => h.id)).toEqual(['b', 'c', 'a']);
    expect(h2).toEqual(h1);
    expect(h1[0]?.score ?? 0).toBeCloseTo(1, 5);
  });
});
