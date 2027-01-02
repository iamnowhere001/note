import { describe, expect, it } from 'vitest';
import { RELATED_LESSON_LIMIT, findRelatedLessons } from './relatedLessons.ts';
import { LESSONS } from './lessons.ts';

describe('卡片 → 相关讲次（M175-02）', () => {
  it('写到「工作记忆 / 专注」的卡，首选讲次落在认知负荷理论', () => {
    const hits = findRelatedLessons('专注与工作记忆：关掉通知，把注意力留给真正要建构的东西。');
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0]!.lesson.id).toBe('load');
    expect(hits[0]!.matched.length).toBeGreaterThan(0);
  });

  it('空白正文不推荐讲次', () => {
    expect(findRelatedLessons('')).toEqual([]);
    expect(findRelatedLessons('   \n  ')).toEqual([]);
  });

  it('默认最多返回 2 讲，limit 可收紧且结果按得分降序、同分按课程顺序', () => {
    const text = '刻意练习、反馈、复盘、刻意训练，还要输出和讲解、提问、讨论，复盘的弱项与目标。';
    const hits = findRelatedLessons(text);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.length).toBeLessThanOrEqual(RELATED_LESSON_LIMIT);
    expect(hits.length).toBeLessThanOrEqual(1 + 1);
    expect(findRelatedLessons(text, 1)).toHaveLength(1);
    for (let i = 1; i < hits.length; i += 1) {
      const prev = hits[i - 1]!;
      const cur = hits[i]!;
      expect(prev.score).toBeGreaterThanOrEqual(cur.score);
      if (prev.score === cur.score) {
        expect(LESSONS.indexOf(prev.lesson)).toBeLessThan(LESSONS.indexOf(cur.lesson));
      }
    }
  });

  it('不命中任何关键词的普通句子不报错，命中结果都在课程表内', () => {
    const hits = findRelatedLessons('周末去东湖骑车，风很好，顺手记一条。');
    for (const hit of hits) {
      expect(LESSONS).toContain(hit.lesson);
      expect(hit.similarity).toBeGreaterThanOrEqual(0);
    }
    expect(Array.isArray(hits)).toBe(true);
  });
});
