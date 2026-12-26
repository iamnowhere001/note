/**
 * 标签建议（M104-09 / 方案 v2 §4.3 / §7.5）：卡片「…」→「建议标签」。
 * - 出站只带笔记截断（≤1200：前 800 + 中略 + 后 400）+ 已有标签名（最多 60 个，且排除笔记里已经写上的）。
 * - 不缓存结果；不自动打标签：模型只给 1–3 个已有标签，点 chip 才走既有加标签与撤销通道。
 * - 输出契约：只收 JSON `{"tags":["已有标签"]}`：1–3 个、必须逐字来自已有标签、不重复；沉默词合法。
 */
import { parseTags } from '@note/core';
import { TAG_SUGGEST_PROMPT, TAG_SUGGEST_ROLE, TAG_SUGGEST_RULES } from '../../design/tagSuggestCopy.ts';
import { stripReasoningText } from './llm.ts';
import {
  defaultAnnotationStorage,
  markAnnotationNotice,
  normalizeModelName,
  readAnnotationNotice,
  stripWrappingQuotes,
  type AnnotationStorage,
} from './annotationStore.ts';
import { clipAnnotationContent } from './annotation.ts';

export const TAG_SUGGEST_NOTICE_KEY = 'note.llm.notice.tags.v1';
export const TAG_SUGGEST_TAGS_MAX = 60;
export const TAG_SUGGEST_MAX = 3;
export const TAG_SUGGEST_NOTE_MAX = 1200;

export interface TagSuggestInput {
  noteId?: string;
  /** 笔记原文（出站前按 clipAnnotationContent 截断到 ≤1200） */
  content: string;
  /** 已有标签名（排除笔记里已写上的；最多 60 个） */
  tags: readonly string[];
}

export interface TagSuggestValue {
  tags: string[];
  model?: string;
  at: number;
}

export type TagSuggestReply =
  | { status: 'ok'; tags: string[]; model: string | null }
  | { status: 'silence' }
  | { status: 'error'; code: 'invalid_output' };

export interface TagSuggestPrompt {
  system: string;
  user: string;
}

function defaultStorage(): AnnotationStorage | null {
  return defaultAnnotationStorage();
}

/** 已有标签里排除这条笔记已经带上的，去重、最多 60 个（保持原有顺序） */
export function suggestableTags(content: string, existing: readonly string[]): string[] {
  const onNote = new Set(parseTags(content).map((tag) => tag.name.toLowerCase()));
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of existing) {
    const name = raw.replace(/^#+/, '').trim();
    const key = name.toLowerCase();
    if (name.length === 0 || onNote.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
    if (out.length >= TAG_SUGGEST_TAGS_MAX) break;
  }
  return out;
}

/** 笔记截断（与单卡批注同一口径：前 800 + 中略 + 后 400），再与标签列表一起组成提示词 */
export function clipTagSuggestNote(content: string): string {
  return clipAnnotationContent(content, TAG_SUGGEST_NOTE_MAX);
}

export function tagSuggestSendSummary(input: TagSuggestInput): { tags: number; chars: number } {
  const tags = suggestableTags(input.content, input.tags);
  return { tags: tags.length, chars: clipTagSuggestNote(input.content).length + tags.join(' ').length };
}

export function isTagSuggestEligible(input: Pick<TagSuggestInput, 'content' | 'tags'>): boolean {
  return input.content.replace(/\s+/g, '').length > 0 && suggestableTags(input.content, input.tags).length > 0;
}

export function buildTagSuggestPrompt(input: TagSuggestInput): TagSuggestPrompt {
  const tags = suggestableTags(input.content, input.tags);
  const user = [
    TAG_SUGGEST_PROMPT.noteLabel,
    '<<<',
    clipTagSuggestNote(input.content),
    '>>>',
    '',
    `${TAG_SUGGEST_PROMPT.tagsLabel}${tags.join('、')}`,
  ].join('\n');
  return { system: `${TAG_SUGGEST_ROLE}\n\n${TAG_SUGGEST_RULES}`, user };
}

function extractJsonObject(raw: string): string | null {
  const text = stripReasoningText(raw).replace(/```(?:json)?/gi, '');
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  return text.slice(start, end + 1);
}

const SILENCE_WORDS = new Set(['无', '没有', 'none']);

function isSilence(reply: string): boolean {
  return SILENCE_WORDS.has(reply.replace(/[\s。.!！~～]/g, '').toLowerCase());
}

function validTags(value: unknown, allowed: readonly string[]): string[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > TAG_SUGGEST_MAX) return null;
  const byKey = new Map(allowed.map((name) => [name.toLowerCase(), name]));
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== 'string') return null;
    const raw = stripWrappingQuotes(item.replace(/^#+/, '').trim());
    const name = byKey.get(raw.toLowerCase());
    if (!name || seen.has(name)) return null;
    seen.add(name);
    out.push(name);
  }
  return out;
}

/** 输出契约：JSON `{"tags":[...]}` 1–3 个、每个都在已有标签里、不重复；沉默词合法；其余 invalid_output。 */
export function parseTagSuggestReply(
  raw: string,
  model: string | null = null,
  existing: readonly string[] = [],
): TagSuggestReply {
  const cleaned = stripReasoningText(raw).trim();
  if (cleaned.length === 0) return { status: 'error', code: 'invalid_output' };
  const allowed = suggestableTags('', existing);
  if (!cleaned.includes('{')) {
    return isSilence(cleaned) ? { status: 'silence' } : { status: 'error', code: 'invalid_output' };
  }
  const jsonText = extractJsonObject(cleaned);
  if (!jsonText) return { status: 'error', code: 'invalid_output' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { status: 'error', code: 'invalid_output' };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { status: 'error', code: 'invalid_output' };
  }
  const tags = validTags((parsed as Record<string, unknown>).tags, allowed);
  if (!tags) return { status: 'error', code: 'invalid_output' };
  return { status: 'ok', tags, model: normalizeModelName(model) };
}

/** 首次发送预览是否已确认过（每台设备只拦一次） */
export function tagSuggestNoticeSeen(storage: AnnotationStorage | null = defaultStorage()): boolean {
  return readAnnotationNotice(storage, TAG_SUGGEST_NOTICE_KEY);
}

export function markTagSuggestNoticeSeen(storage: AnnotationStorage | null = defaultStorage()): void {
  markAnnotationNotice(storage, TAG_SUGGEST_NOTICE_KEY);
}
