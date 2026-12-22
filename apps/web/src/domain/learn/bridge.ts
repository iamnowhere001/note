/** 回到你的卡片：用关键词把每一讲与用户自己的卡片桥接起来（纯本地、确定性、不联网）。 */
import type { NoteView } from '../notes/view.ts';
import { splitCardTags } from '../notes/view.ts';
import { richToPlain } from '../rich/richText.ts';

export interface BridgeHit {
  note: NoteView;
  score: number;
  matched: string[];
}

export interface HighlightSegment {
  text: string;
  hit: boolean;
}

/** 一张卡片与一讲的相关度：命中的不同关键词数量（去重、大小写不敏感） */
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

export function pickBridgeNotes(
  notes: readonly NoteView[],
  keywords: readonly string[],
  limit = 3,
): BridgeHit[] {
  if (limit <= 0 || keywords.length === 0) return [];
  const hits: BridgeHit[] = [];
  for (const note of notes) {
    if (note.deletedAt !== null) continue;
    const { score, matched } = scoreBridge(note.content, keywords);
    if (score > 0) hits.push({ note, score, matched });
  }
  hits.sort(
    (a, b) =>
      b.score - a.score ||
      b.note.createdAt - a.note.createdAt ||
      (a.note.id < b.note.id ? -1 : a.note.id > b.note.id ? 1 : 0),
  );
  return hits.slice(0, limit);
}

/** 卡片正文 → 适合在桥接列表里展示的纯文本片段（去标签、去富文本标记、压缩空白、截断） */
export function plainSnippet(content: string, max = 112): string {
  const body = splitCardTags(content).body;
  const plain = richToPlain(body).replace(/\s+/g, ' ').trim();
  if (plain.length <= max) return plain;
  return `${plain.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 把文本按命中的关键词切成高亮片段（长词优先；大小写不敏感） */
export function splitHighlights(text: string, keywords: readonly string[]): HighlightSegment[] {
  const words = [...new Set(keywords.map((k) => k.trim()).filter((k) => k.length > 0))].sort((a, b) => b.length - a.length);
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
