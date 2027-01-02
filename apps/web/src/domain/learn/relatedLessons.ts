/**
 * 卡片 → 相关讲次（M175-02）：与「回到你的笔记」同一把尺（本机向量相似度 + 关键词命中）反向给 99 讲 / 九讲打分，
 * 相关笔记弹窗取 Top 1–2 讲作为一行出口；纯本机、确定性、不联网，不改 bridge 里现有的排序。
 */
import { cosineSimilarity } from '@note/core';
import { cachedEmbed } from '../notes/related.ts';
import { BRIDGE_SEMANTIC_MIN, lessonProfileText, notePlainText, scoreBridge } from './bridge.ts';
import { LESSONS } from './lessons.ts';
import type { LearnLesson } from './types.ts';

/** 每个命中的关键词带来的小幅加分（与 bridge 同口径，最多算 3 个） */
const LESSON_KEYWORD_BOOST = 0.05;
export const RELATED_LESSON_LIMIT = 2;

export interface RelatedLessonHit {
  lesson: LearnLesson;
  score: number;
  similarity: number;
  matched: string[];
}

interface ScoredHit extends RelatedLessonHit {
  order: number;
}

/** 一张卡与一讲的相关度：关键词命中 + 画像文本的向量相似度；同一把尺见 bridge.ts */
export function findRelatedLessons(content: string, limit = RELATED_LESSON_LIMIT): RelatedLessonHit[] {
  if (limit <= 0) return [];
  const plain = notePlainText(content);
  if (plain.length === 0) return [];
  const noteVec = cachedEmbed(plain);
  const hits: ScoredHit[] = [];
  LESSONS.forEach((lesson, order) => {
    const { matched } = scoreBridge(plain, lesson.bridgeKeywords);
    const similarity = Math.max(0, cosineSimilarity(noteVec, cachedEmbed(lessonProfileText(lesson))));
    if (matched.length === 0 && similarity < BRIDGE_SEMANTIC_MIN) return;
    const score = similarity + LESSON_KEYWORD_BOOST * Math.min(matched.length, 3);
    hits.push({ lesson, score, similarity, matched, order });
  });
  hits.sort((a, b) => b.score - a.score || a.order - b.order);
  return hits.slice(0, limit).map(({ order: _order, ...hit }) => hit);
}
