import { describe, expect, it } from 'vitest';
import {
  RELATED_DIM,
  RELATED_MIN_SCORE,
  cosineSimilarity,
  embedText,
  relatedNotes,
  sharedClues,
  type RelatedCandidate,
} from './related.ts';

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

  it('使用 2048 维向量降低哈希碰撞，向量维度与 RELATED_DIM 一致', () => {
    expect(RELATED_DIM).toBe(2048);
    expect(embedText('本地优先的卡片笔记')).toHaveLength(2048);
  });

  it('标签是放大器而非凭空关联：同标签但内容无关的两本书不过阈值，正文有重合时标签加权排前', () => {
    const a = note('a', '#读书 读《卡片笔记写作法》：链接比收藏重要');
    const b = note('b', '#读书 读《人类简史》：认知革命让智人讲故事');
    expect(cosineSimilarity(embedText(a.content), embedText(b.content))).toBeLessThan(RELATED_MIN_SCORE);
    expect(relatedNotes(a, [b])).toEqual([]);

    const target = note('t', '#复盘 持续复盘与回顾方法让行动更稳');
    const tagged = note('tagged', '#复盘 持续复盘与回顾方法，把经验留下来');
    const untagged = note('untagged', '持续复盘与回顾方法，把经验留下来');
    const scores = [tagged, untagged].map((c) => relatedNotes(target, [c])[0]?.score ?? 0);
    expect(scores[0]!).toBeGreaterThan(scores[1]!);
  });

  it('书名号内的完整书名形成独立信号：共享《人类简史》的笔记排在其它书前面', () => {
    const target = note('t', '重读《人类简史》里关于想象的章节，很有启发');
    const otherBook = note('other', '读《未来简史》的思考：技术与人的关系，重读一章', 9_000);
    const sameBook = note('same', '《人类简史》读书笔记：虚构故事与共同体', 1_000);
    const hits = relatedNotes(target, [otherBook, sameBook]);
    expect(hits[0]?.id).toBe('same');
  });

  it('虚词与常见虚词词组不制造假相关：语法词密集但主题无关的句子不误判', () => {
    const a = note('a', '这个是我们在路上看到的，他说也可以先放在那里');
    const b = note('b', '那个是你昨天买来的，我觉得还是放在那里比较好');
    expect(relatedNotes(a, [b])).toEqual([]);
    const clues = sharedClues(a.content, b.content);
    for (const stop of ['这个', '那个', '的是', '可以', '还是', '我们']) expect(clues).not.toContain(stop);
    expect(clues.every((c) => Array.from(c).length >= 2)).toBe(true);
  });

  it('sharedClues 提取极大公共词组：给出完整可读线索而非跨字碎片，且按长度优先稳定排序', () => {
    const clues = sharedClues('愿意回头重读旧笔记，才算真正读懂一本书。', '重读旧笔记时，才发现很多想法早就写过。');
    expect(clues).toContain('重读旧笔记');
    expect(clues).not.toContain('重读旧');
    expect(clues).not.toContain('读旧笔');
    expect(clues.every((c) => Array.from(c).length >= 2)).toBe(true);

    const life = sharedClues('周末去东湖绿道骑车，傍晚的风很舒服。', '东湖绿道骑了一圈，傍晚的风比早上更舒服。');
    expect(life.some((c) => c.includes('东湖绿道'))).toBe(true);
    expect(sharedClues('番茄炒蛋的做法', '完全无关的星际航行')).toEqual([]);
  });
});
