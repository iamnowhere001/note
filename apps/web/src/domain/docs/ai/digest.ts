/**
 * 文档 AI 只读②·文档要点（M104-07 / 方案 v2 §4.3 / §7.3）：3–5 条、每条 ≤40 字。
 * - 出站只带文档标题 + 截断正文（≤4000 字：前 2400 + 中略 + 后 1600）；不写文档。
 * - 缓存 `note.doc.ai.v1.<docId>.<hash>.digest`（哈希含标题 + 截断正文），命名空间最多 50 条按 at 淘汰。
 * - 输出契约：只收 JSON 对象 `{"points":[...]}`（3–5 条、每条 1–40 字、互不相同）；沉默词合法；其余判 invalid_output。
 */
import { DOC_DIGEST_COPY, DOC_DIGEST_INSERT_COPY, DOC_DIGEST_PROMPT } from '../../../design/docAiCopy.ts';
import { stripReasoningText } from '../../ai/llm.ts';
import {
  buildAnnotationLine,
  cleanAnnotationLine,
  defaultAnnotationStorage,
  normalizeModelName,
  stripWrappingQuotes,
  writeAnnotationEntry,
  type AnnotationStorage,
} from '../../ai/annotationStore.ts';
import { hashText } from '../../common/text.ts';
import { clipDocForDigest, DOC_DIGEST_MAX } from './docChunks.ts';
import { docAskNoticeSeen, DOC_AI_CACHE_MAX, DOC_AI_CACHE_PREFIX, DOC_ASK_NOTICE_KEY, isDocSilenceReply } from './selectionAsk.ts';

export const DOC_DIGEST_POINTS_MIN = 3;
export const DOC_DIGEST_POINTS_MAX = 5;
export const DOC_DIGEST_POINT_MAX = 40;

export interface DocDigestInput {
  docId: string;
  title: string;
  /** 文档原文（出站前按 clipDocForDigest 截断到 ≤4000） */
  content: string;
}

export interface DocDigestValue {
  points: string[];
  model?: string;
  at: number;
}

export type DocDigestReply =
  | { status: 'ok'; points: string[]; model: string | null }
  | { status: 'silence' }
  | { status: 'error'; code: 'invalid_output' };

export interface DocDigestPrompt {
  system: string;
  user: string;
}

function defaultStorage(): AnnotationStorage | null {
  return defaultAnnotationStorage();
}

function digestHash(input: Pick<DocDigestInput, 'title' | 'content'>): string {
  return hashText(`${input.title.trim()}\n${clipDocForDigest(input.content)}`).toString(36);
}

/** 缓存键：note.doc.ai.v1.<docId>.<hash>.digest */
export function docDigestCacheKey(input: DocDigestInput): string {
  return `${DOC_AI_CACHE_PREFIX}${input.docId}.${digestHash(input)}.digest`;
}

export function buildDocDigestPrompt(input: DocDigestInput): DocDigestPrompt {
  const lines = [
    `${DOC_DIGEST_PROMPT.titleLabel}${input.title.trim().slice(0, 120)}`,
    '',
    DOC_DIGEST_PROMPT.bodyLabel,
    '<<<',
    clipDocForDigest(input.content),
    '>>>',
  ];
  return { system: DOC_DIGEST_PROMPT.system, user: lines.join('\n') };
}

function validPoints(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length < DOC_DIGEST_POINTS_MIN || value.length > DOC_DIGEST_POINTS_MAX) return null;
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== 'string') return null;
    const point = stripWrappingQuotes(item.replace(/^\s*(?:\d+[.、)）]|[-*•])\s*/, '').trim());
    if (point.length === 0 || point.length > DOC_DIGEST_POINT_MAX) return null;
    if (seen.has(point)) return null;
    seen.add(point);
    out.push(point);
  }
  return out;
}

/** 输出契约：整段沉默词 → silence；JSON 对象里 3–5 条互异 ≤40 字要点 → ok；缺字段 / 条数不对 / 超长 / 非 JSON → invalid_output */
export function parseDocDigestReply(raw: string, model: string | null = null): DocDigestReply {
  const cleaned = stripReasoningText(raw).trim();
  if (cleaned.length === 0) return { status: 'error', code: 'invalid_output' };
  if (!cleaned.includes('{')) {
    const line = firstPlainLine(cleaned);
    if (isDocSilenceReply(line)) return { status: 'silence' };
    return { status: 'error', code: 'invalid_output' };
  }
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (end <= start) return { status: 'error', code: 'invalid_output' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned.slice(start, end + 1).replace(/```(?:json)?/gi, ''));
  } catch {
    return { status: 'error', code: 'invalid_output' };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return { status: 'error', code: 'invalid_output' };
  const points = validPoints((parsed as Record<string, unknown>).points);
  if (!points) return { status: 'error', code: 'invalid_output' };
  return { status: 'ok', points, model: normalizeModelName(model) };
}

function firstPlainLine(text: string): string {
  for (const source of text.split(/\r?\n/)) {
    const line = cleanAnnotationLine(source);
    if (line.length > 0) return stripWrappingQuotes(line);
  }
  return '';
}

export function validateDocDigestEntry(value: unknown): DocDigestValue | null {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  const points = validPoints(record.points);
  if (!points) return null;
  const at = typeof record.at === 'number' && Number.isFinite(record.at) ? record.at : 0;
  const model = normalizeModelName(record.model);
  return model ? { points, model, at } : { points, at };
}

export function readDocDigest(input: DocDigestInput, storage: AnnotationStorage | null = defaultStorage()): DocDigestValue | null {
  try {
    const raw = storage?.getItem(docDigestCacheKey(input)) ?? null;
    if (!raw) return null;
    return validateDocDigestEntry(JSON.parse(raw));
  } catch {
    return null;
  }
}

/** 写入缓存：同槽只留最新；命名空间 ≤50 条按 at 淘汰最旧 */
export function writeDocDigest(
  input: DocDigestInput,
  entry: { points: string[]; model?: string; at?: number },
  storage: AnnotationStorage | null = defaultStorage(),
): DocDigestValue | null {
  const points = validPoints(entry.points);
  if (!points) return null;
  const plain = buildAnnotationLine({ text: points.join('|'), model: entry.model, at: entry.at }, () => points.join('|'));
  if (!plain) return null;
  const value: DocDigestValue = plain.model ? { points, model: plain.model, at: plain.at } : { points, at: plain.at };
  const key = docDigestCacheKey(input);
  const stored = writeAnnotationEntry(
    storage,
    { key, namespacePrefix: DOC_AI_CACHE_PREFIX, ownPrefixes: [key], max: DOC_AI_CACHE_MAX },
    value,
  );
  return stored ? value : null;
}

/** 首次发送预览（与文档选区共用每设备一次标记与文案结构） */
export function docDigestNoticeSeen(storage: AnnotationStorage | null = defaultStorage()): boolean {
  return docAskNoticeSeen(storage);
}

export const DOC_DIGEST_NOTICE_KEY = DOC_ASK_NOTICE_KEY;

/** 要点插入文末的 Markdown 块（M104-08，ADR-0058）：二级标题 + 无序列表；前后留空行与原文分开 */
export function digestInsertMarkdown(points: readonly string[]): string {
  return `\n\n## ${DOC_DIGEST_INSERT_COPY.heading}\n\n${points.map((point) => `- ${point}`).join('\n')}\n`;
}

/** 预览里的字数：截断后的实际出站字数 */
export function docDigestSendChars(input: DocDigestInput): number {
  return clipDocForDigest(input.content).length;
}

export { DOC_DIGEST_COPY, DOC_DIGEST_MAX };