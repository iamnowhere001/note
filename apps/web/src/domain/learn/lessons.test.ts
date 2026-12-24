import { describe, expect, it } from 'vitest';
import { CHECK_QUESTIONS } from './check.ts';
import {
  CHAPTERS,
  LEARN_TAG,
  LESSONS,
  chapterOf,
  getLesson,
  lessonNeighbors,
  lessonOrder,
  lessonTag,
  lessonTagName,
  lessonsByChapter,
  suggestLesson,
} from './lessons.ts';

describe('学习 · 九讲内容完整性', () => {
  it('三卷 × 三讲共九讲，顺序与 id 唯一', () => {
    expect(CHAPTERS.map((c) => c.name)).toEqual(['什么是学习', '学习什么', '如何高效学习']);
    expect(LESSONS).toHaveLength(9);
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(9);
    for (const chapter of CHAPTERS) {
      expect(lessonsByChapter(chapter.id)).toHaveLength(3);
    }
    expect(LESSONS.map((l) => lessonOrder(l.id))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('每一讲都有完整可读的正文、图示、练习与桥接关键词', () => {
    for (const lesson of LESSONS) {
      expect(lesson.title.length, lesson.id).toBeGreaterThan(2);
      expect(lesson.subtitle.length, lesson.id).toBeGreaterThan(2);
      expect(lesson.thesis.length, lesson.id).toBeGreaterThan(20);
      expect(lesson.minutes, lesson.id).toBeGreaterThanOrEqual(3);
      expect(lesson.concepts.length, lesson.id).toBeGreaterThanOrEqual(3);
      expect(lesson.sections.length, lesson.id).toBeGreaterThanOrEqual(3);
      for (const section of lesson.sections) {
        expect(section.heading.length, lesson.id).toBeGreaterThan(0);
        expect(section.paragraphs.length, lesson.id).toBeGreaterThanOrEqual(1);
        for (const paragraph of section.paragraphs) {
          expect(paragraph.length, lesson.id).toBeGreaterThan(20);
          // 行内加粗标记必须成对闭合
          expect(paragraph.split('**').length % 2, `${lesson.id} 段落加粗标记未闭合`).toBe(1);
        }
      }
      expect(lesson.figure.title.length, lesson.id).toBeGreaterThan(0);
      expect(lesson.figure.kind, lesson.id).toMatch(/^(steps|layers|pair|triad)$/);
      if (lesson.figure.kind === 'steps' || lesson.figure.kind === 'layers' || lesson.figure.kind === 'triad') {
        expect(lesson.figure.items.length, lesson.id).toBeGreaterThanOrEqual(2);
        for (const item of lesson.figure.items) {
          expect(item.label.length, lesson.id).toBeGreaterThan(0);
          expect(item.text.length, lesson.id).toBeGreaterThan(4);
        }
      } else {
        expect(lesson.figure.left.items.length, lesson.id).toBeGreaterThanOrEqual(3);
        expect(lesson.figure.right.items.length, lesson.id).toBeGreaterThanOrEqual(3);
      }
      expect(lesson.takeaways.length, lesson.id).toBe(3);
      expect(lesson.toolNote.length, lesson.id).toBeGreaterThan(20);
      expect(lesson.practice.steps.length, lesson.id).toBeGreaterThanOrEqual(3);
      expect(lesson.practice.minutes, lesson.id).toBeGreaterThan(0);
      expect(lesson.practice.prompt.length, lesson.id).toBeGreaterThan(8);
      expect(lesson.bridgeKeywords.length, lesson.id).toBeGreaterThanOrEqual(8);
      for (const keyword of lesson.bridgeKeywords) {
        expect(keyword.trim().length, `${lesson.id} 关键词过短`).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('学习体检九题一一对应九讲，并覆盖三个维度', () => {
    expect(CHECK_QUESTIONS).toHaveLength(9);
    expect(CHECK_QUESTIONS.map((q) => q.lessonId)).toEqual(LESSONS.map((l) => l.id));
    for (const question of CHECK_QUESTIONS) {
      expect(question.options.map((o) => o.score)).toEqual([0, 1, 2, 3]);
      expect(getLesson(question.lessonId)?.chapter).toBe(question.dimension);
    }
  });

  it('查询函数：未知 id 返回 null，章节与相邻讲次正确', () => {
    expect(getLesson('schema')?.title).toBe('表征、图式与心智模型');
    expect(getLesson('nope')).toBeNull();
    expect(getLesson(null)).toBeNull();
    expect(lessonOrder('nope')).toBe(0);
    expect(chapterOf('how').ordinal).toBe('卷三');
    expect(lessonNeighbors('schema').prev).toBeNull();
    expect(lessonNeighbors('schema').next?.id).toBe('tacit');
    expect(lessonNeighbors('deliberate').next).toBeNull();
    expect(lessonNeighbors('nope')).toEqual({ prev: null, next: null });
    expect(LEARN_TAG).toBe('学习');
  });

  it('继续学习：优先第一讲未读，其次第一讲未练，全部完成回到第一讲', () => {
    expect(suggestLesson([], []).id).toBe('schema');
    expect(suggestLesson(['schema', 'tacit'], []).id).toBe('difficulty');
    const all = LESSONS.map((l) => l.id);
    expect(suggestLesson(all, ['schema']).id).toBe('tacit');
    expect(suggestLesson(all, all).id).toBe('schema');
  });

  it('继续学习：最近体检的弱项讲次优先（未读优先于未练），非法 id 忽略', () => {
    const all = LESSONS.map((l) => l.id);
    // schema 已读、tacit 未读；体检弱项 tacit → 即使不是第一讲未读也先推 tacit
    expect(suggestLesson(['schema'], [], ['tacit']).id).toBe('tacit');
    // 弱项已读未练：先读完其余未读，再回到弱项
    expect(suggestLesson(['schema'], [], ['schema']).id).toBe('tacit');
    expect(suggestLesson(all, [], ['research']).id).toBe('research');
    // 弱项全部读完也练过 → 走原有顺序
    expect(suggestLesson(all, all, ['research']).id).toBe('schema');
    expect(suggestLesson([], [], ['nope']).id).toBe('schema');
  });

  it('练习卡标签带讲次：去掉标签边界字符并限长，结果可被标签解析识别', () => {
    expect(lessonTag('综合调研')).toBe('学习/综合调研');
    expect(lessonTag('ICAP 框架')).toBe('学习/ICAP框架');
    expect(lessonTag('表征、图式与心智模型')).toBe('学习/表征图式与心智模型');
    expect(lessonTag('  ')).toBe('学习');
    expect(lessonTagName('很长的讲名'.repeat(10))).toHaveLength(16);
  });
});
