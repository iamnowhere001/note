/** 回到你的笔记：把每一讲与用户自己的笔记桥接起来（纯本地、确定性、不联网）。
 *  相关度 = 本机向量相似度（召回主题相近的）+ 关键词命中（解释与高亮）；缺省画像文本时退化为纯关键词匹配（旧行为）。
 */
import { cosineSimilarity } from '@note/core';
import type { NoteView } from '../notes/view.ts';
import { splitCardTags } from '../notes/view.ts';
import { cachedEmbed } from '../notes/related.ts';
import { richToPlain } from '../rich/richText.ts';

/** 桥接语义召回的相似度下限：低于它且没有关键词命中的笔记不算相关 */
export const BRIDGE_SEMANTIC_MIN = 0.12;
/** 每个关键词命中带来的小幅加分（最多算 3 个），避免高频词仅凭子串压过语义更近的笔记 */
const BRIDGE_KEYWORD_BOOST = 0.05;

export interface BridgeHit {
  note: NoteView;
  score: number;
  matched: string[];
  /** 与这一讲画像文本的余弦相似度（0–1）；未传画像文本时为 0 */
  similarity: number;
}

/** 讲义画像文本：标题 + 命题 + 概念 + 要点 + 桥接关键词，用于本机向量相似度召回 */
export function lessonProfileText(lesson: {
  title: string;
  thesis: string;
  concepts: readonly string[];
  takeaways: readonly string[];
  bridgeKeywords: readonly string[];
}): string {
  return [
    lesson.title,
    lesson.thesis,
    lesson.concepts.join(' '),
    lesson.takeaways.join(' '),
    lesson.bridgeKeywords.join(' '),
  ].join(' ');
}

export interface HighlightSegment {
  text: string;
  hit: boolean;
}

/** 一张笔记与一讲的相关度：命中的不同关键词数量（去重、大小写不敏感） */
export function scoreBridge(content: string, keywords: readonly string[]): { score: number; matched: string[] } {
  const haystack = content.toLowerCase();
  const matched: string[] = [];
  for (const raw of keywords) {
    const keyword = raw.trim();
    if (keyword.length === 0) continue;
    const needle = keyword.toLowerCase();
    if (matched.some((m) => m.toLowerCase() === needle)) continue;
    if (haystack.includes(needle)) matched.push(keyword);
  }
  return { score: matched.length, matched };
}

function collectBridgeHits(notes: readonly NoteView[], keywords: readonly string[], profileText?: string): BridgeHit[] {
  const profileVec = profileText ? cachedEmbed(profileText) : null;
  const hits: BridgeHit[] = [];
  for (const note of notes) {
    if (note.deletedAt !== null) continue;
    const { matched } = scoreBridge(note.content, keywords);
    let similarity = 0;
    if (profileVec) {
      const body = plainOf(note.content);
      if (body.length > 0) similarity = Math.max(0, cosineSimilarity(cachedEmbed(body), profileVec));
    }
    const semanticHit = profileVec !== null && similarity >= BRIDGE_SEMANTIC_MIN;
    if (matched.length === 0 && !semanticHit) continue;
    const score = profileVec ? similarity + BRIDGE_KEYWORD_BOOST * Math.min(matched.length, 3) : matched.length;
    hits.push({ note, score, matched, similarity });
  }
  hits.sort(
    (a, b) =>
      b.score - a.score ||
      b.note.createdAt - a.note.createdAt ||
      (a.note.id < b.note.id ? -1 : a.note.id > b.note.id ? 1 : 0),
  );
  return hits;
}

export function pickBridgeNotes(
  notes: readonly NoteView[],
  keywords: readonly string[],
  limit = 3,
  profileText?: string,
): BridgeHit[] {
  if (limit <= 0 || (keywords.length === 0 && !profileText)) return [];
  return collectBridgeHits(notes, keywords, profileText).slice(0, limit);
}

/** 与这一讲相关的全部笔记数（用于「相关 N 张」与「先看最相关的 3 张」提示） */
export function countBridgeMatches(
  notes: readonly NoteView[],
  keywords: readonly string[],
  profileText?: string,
): number {
  if (keywords.length === 0 && !profileText) return 0;
  return collectBridgeHits(notes, keywords, profileText).length;
}

function plainOf(content: string): string {
  const body = splitCardTags(content).body;
  return richToPlain(body).replace(/\s+/g, ' ').trim();
}

/** 卡片正文 → 纯文本（去标签、去富文本标记、压缩空白）；供卡片 → 讲次的反向打分复用（M175-02） */
export function notePlainText(content: string): string {
  return plainOf(content);
}

/** 笔记正文 → 适合在桥接列表里展示的纯文本片段（去标签、去富文本标记、压缩空白、截断） */
export function plainSnippet(content: string, max = 112): string {
  const plain = plainOf(content);
  if (plain.length <= max) return plain;
  return `${plain.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

/**
 * 桥接片段：长笔记不再只截开头，而是把第一个命中关键词留在可见窗口里（两侧补省略号）。
 * 关键词靠前或没有命中时退回普通截断。
 */
export function bridgeSnippet(content: string, keywords: readonly string[], max = 112): string {
  const plain = plainOf(content);
  if (plain.length <= max) return plain;
  const lower = plain.toLowerCase();
  let first = -1;
  let firstLength = 0;
  for (const raw of keywords) {
    const keyword = raw.trim().toLowerCase();
    if (keyword.length === 0) continue;
    const index = lower.indexOf(keyword);
    if (index >= 0 && (first < 0 || index < first)) {
      first = index;
      firstLength = keyword.length;
    }
  }
  if (first < 0 || first <= Math.floor(max * 0.4)) {
    return `${plain.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
  }
  const budget = Math.max(4, max - 2);
  let start = Math.max(0, first - Math.floor(budget * 0.3));
  let end = Math.min(plain.length, Math.max(start + budget, first + firstLength));
  if (end - start > budget) end = start + budget;
  if (end >= plain.length) {
    end = plain.length;
    start = Math.max(0, end - budget);
  }
  const prefix = start > 0 ? '…' : '';
  const suffix = end < plain.length ? '…' : '';
  return `${prefix}${plain.slice(start, end).trim()}${suffix}`;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 把文本按命中的关键词切成高亮片段（长词优先；大小写不敏感） */
export function splitHighlights(text: string, keywords: readonly string[]): HighlightSegment[] {
  const words = [...new Set(keywords.map((k) => k.trim()).filter((k) => k.length > 0))].sort(
    (a, b) => b.length - a.length,
  );
  if (words.length === 0 || text.length === 0) return text.length > 0 ? [{ text, hit: false }] : [];
  const re = new RegExp(words.map(escapeRegExp).join('|'), 'gi');
  const segments: HighlightSegment[] = [];
  let cursor = 0;
  for (const match of text.matchAll(re)) {
    const start = match.index ?? 0;
    const value = match[0];
    if (value.length === 0) continue;
    if (start > cursor) segments.push({ text: text.slice(cursor, start), hit: false });
    segments.push({ text: value, hit: true });
    cursor = start + value.length;
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), hit: false });
  return segments;
}
