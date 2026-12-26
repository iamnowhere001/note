/**
 * 相关挑选（M104-09 / 方案 v2 §4.3 / §7.5）：相关笔记弹窗右栏「让大模型挑一挑」。
 * - 出站只带当前笔记（≤800 字）+ top 8 候选摘要（每条 ≤120 字）；不改笔记、不自动打开笔记。
 * - 缓存 `note.related.ai.v1.<noteId>.<hash>`：哈希含当前笔记与候选 id+摘要，任何一边变了即失配；最多 50 条按 at 淘汰。
 * - 输出契约：只收 JSON `{"picks":[{"id":"候选 id","reason":"≤20 字"}]}`：1–3 条、id 必须来自候选、不重复；沉默词合法。
 * 纯逻辑，不联网、不读 React；实际请求在 api/llm.ts 的 requestRelatedPick。
 */
import { RELATED_PICK_PROMPT, RELATED_PICK_ROLE, RELATED_PICK_RULES } from '../../design/relatedAiCopy.ts';
import { stripReasoningText } from './llm.ts';
import {
  defaultAnnotationStorage,
  markAnnotationNotice,
  normalizeModelName,
  readAnnotationNotice,
  stripWrappingQuotes,
  writeAnnotationEntry,
  type AnnotationStorage,
} from './annotationStore.ts';
import { hashText } from '../common/text.ts';
import { splitCardTags } from '../notes/view.ts';

export const RELATED_PICK_CACHE_PREFIX = 'note.related.ai.v1.';
export const RELATED_PICK_CACHE_MAX = 50;
export const RELATED_PICK_NOTICE_KEY = 'note.llm.notice.related.v1';
export const RELATED_PICK_MAX = 3;
export const RELATED_PICK_REASON_MAX = 20;
export const RELATED_NOTE_MAX = 800;
export const RELATED_CANDIDATE_LIMIT = 8;
export const RELATED_EXCERPT_MAX = 120;

export interface RelatedPickCandidate {
  id: string;
  excerpt: string;
}

export interface RelatedPickInput {
  noteId: string;
  /** 当前笔记原文（提示词与缓存键都先按 clipRelatedNote 截断到 ≤800） */
  content: string;
  candidates: readonly RelatedPickCandidate[];
}

export interface RelatedPick {
  id: string;
  reason: string;
}

export interface RelatedPickValue {
  picks: RelatedPick[];
  model?: string;
  at: number;
}

export type RelatedPickReply =
  | { status: 'ok'; picks: RelatedPick[]; model: string | null }
  | { status: 'silence' }
  | { status: 'error'; code: 'invalid_output' };

export interface RelatedPickPrompt {
  system: string;
  user: string;
}

function defaultStorage(): AnnotationStorage | null {
  return defaultAnnotationStorage();
}

/** 当前笔记最小片段：只取前 800 字（严格 ≤ 800，不拼中略） */
export function clipRelatedNote(content: string, max = RELATED_NOTE_MAX): string {
  return content.trim().slice(0, max);
}

/** 候选摘要：压成单行并截到 ≤120 字 */
export function clipRelatedExcerpt(content: string, max = RELATED_EXCERPT_MAX): string {
  return content.replace(/\s+/g, ' ').trim().slice(0, max);
}

/** 从联想结果构造候选：去掉卡内标签标记、压成单行摘要；去重、最多 8 条 */
export function buildRelatedCandidates(
  items: readonly { id: string; content: string }[],
  limit = RELATED_CANDIDATE_LIMIT,
): RelatedPickCandidate[] {
  const out: RelatedPickCandidate[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (out.length >= limit) break;
    if (!item.id || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push({ id: item.id, excerpt: clipRelatedExcerpt(splitCardTags(item.content).body) });
  }
  return out;
}

/** 候选规范化：去空 id、去重、摘要截断、最多 8 条（提示词、校验、缓存键共用同一份口径） */
export function normalizeRelatedCandidates(
  candidates: readonly RelatedPickCandidate[],
  limit = RELATED_CANDIDATE_LIMIT,
): RelatedPickCandidate[] {
  const out: RelatedPickCandidate[] = [];
  const seen = new Set<string>();
  for (const candidate of candidates) {
    if (out.length >= limit) break;
    const id = candidate.id.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, excerpt: clipRelatedExcerpt(candidate.excerpt) });
  }
  return out;
}

function relatedPickHash(input: RelatedPickInput): string {
  const candidates = normalizeRelatedCandidates(input.candidates)
    .map((c) => `${c.id}\u0001${c.excerpt}`)
    .join('\n');
  return hashText(`${input.noteId}\n${clipRelatedNote(input.content)}\n${candidates}`).toString(36);
}

/** 缓存键：note.related.ai.v1.<noteId>.<hash>（当前笔记或任一候选摘要变了就失配） */
export function relatedPickCacheKey(input: RelatedPickInput): string {
  return `${RELATED_PICK_CACHE_PREFIX}${input.noteId}.${relatedPickHash(input)}`;
}

export function buildRelatedPickPrompt(input: RelatedPickInput): RelatedPickPrompt {
  const candidates = normalizeRelatedCandidates(input.candidates);
  const lines = [
    RELATED_PICK_PROMPT.noteLabel,
    '<<<',
    clipRelatedNote(input.content),
    '>>>',
    '',
    RELATED_PICK_PROMPT.candidatesLabel,
    ...candidates.map((c) => RELATED_PICK_PROMPT.candidateLine(c.id, c.excerpt)),
  ];
  return { system: `${RELATED_PICK_ROLE}\n\n${RELATED_PICK_RULES}`, user: lines.join('\n') };
}

/** 首次发送预览用：出站摘要（候选条数 + 截断后的总字数） */
export function relatedPickSendSummary(input: RelatedPickInput): { candidates: number; chars: number } {
  const candidates = normalizeRelatedCandidates(input.candidates);
  const chars = clipRelatedNote(input.content).length + candidates.reduce((sum, c) => sum + c.excerpt.length, 0);
  return { candidates: candidates.length, chars };
}

export function isRelatedPickEligible(input: Pick<RelatedPickInput, 'content' | 'candidates'>): boolean {
  return input.content.replace(/\s+/g, '').length > 0 && normalizeRelatedCandidates(input.candidates).length > 0;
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

function validPicks(value: unknown, allowedIds: ReadonlySet<string>): RelatedPick[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > RELATED_PICK_MAX) return null;
  const out: RelatedPick[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) return null;
    const record = item as Record<string, unknown>;
    const id = typeof record.id === 'string' ? record.id.trim() : '';
    const reason = typeof record.reason === 'string' ? stripWrappingQuotes(record.reason.trim()) : '';
    if (!allowedIds.has(id) || seen.has(id)) return null;
    if (reason.length === 0 || reason.length > RELATED_PICK_REASON_MAX) return null;
    seen.add(id);
    out.push({ id, reason });
  }
  return out;
}

/** 输出契约：JSON `{"picks":[...]}` 1–3 条、id 必须来自候选、理由 1–20 字、不重复；沉默词合法；其余 invalid_output。 */
export function parseRelatedPickReply(
  raw: string,
  model: string | null = null,
  candidates: readonly RelatedPickCandidate[] = [],
): RelatedPickReply {
  const cleaned = stripReasoningText(raw).trim();
  if (cleaned.length === 0) return { status: 'error', code: 'invalid_output' };
  const allowedIds = new Set(normalizeRelatedCandidates(candidates).map((c) => c.id));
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
  const picks = validPicks((parsed as Record<string, unknown>).picks, allowedIds);
  if (!picks) return { status: 'error', code: 'invalid_output' };
  return { status: 'ok', picks, model: normalizeModelName(model) };
}

function validateStoredValue(value: unknown, candidates: readonly RelatedPickCandidate[]): RelatedPickValue | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const allowedIds = new Set(normalizeRelatedCandidates(candidates).map((c) => c.id));
  const picks = validPicks(record.picks, allowedIds);
  if (!picks) return null;
  const at = typeof record.at === 'number' && Number.isFinite(record.at) ? record.at : 0;
  const model = normalizeModelName(record.model);
  return model ? { picks, model, at } : { picks, at };
}

/** 读取当前输入对应的缓存；坏 JSON、结构不合法或存储异常返回 null（调用方负责总开关 / 功能开关门控） */
export function readRelatedPick(
  input: RelatedPickInput,
  storage: AnnotationStorage | null = defaultStorage(),
): RelatedPickValue | null {
  try {
    const raw = storage?.getItem(relatedPickCacheKey(input)) ?? null;
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return validateStoredValue(parsed, input.candidates);
  } catch {
    return null;
  }
}

/** 写入缓存：命名空间最多 50 条按 at 淘汰最旧；同键覆盖；存储异常仍返回本次结果 */
export function writeRelatedPick(
  input: RelatedPickInput,
  value: { picks: readonly RelatedPick[]; model?: string; at?: number },
  storage: AnnotationStorage | null = defaultStorage(),
): RelatedPickValue | null {
  const allowedIds = new Set(normalizeRelatedCandidates(input.candidates).map((c) => c.id));
  const picks = validPicks(
    value.picks.map((p) => ({ id: p.id, reason: p.reason })),
    allowedIds,
  );
  if (!picks) return null;
  const model = normalizeModelName(value.model);
  const at = typeof value.at === 'number' && Number.isFinite(value.at) ? value.at : Date.now();
  const line: RelatedPickValue = model ? { picks, model, at } : { picks, at };
  return writeAnnotationEntry(
    storage,
    {
      key: relatedPickCacheKey(input),
      namespacePrefix: RELATED_PICK_CACHE_PREFIX,
      ownPrefixes: [relatedPickCacheKey(input)],
      max: RELATED_PICK_CACHE_MAX,
    },
    line,
  ) as RelatedPickValue | null;
}

/** 首次发送预览是否已确认过（每台设备只拦一次） */
export function relatedPickNoticeSeen(storage: AnnotationStorage | null = defaultStorage()): boolean {
  return readAnnotationNotice(storage, RELATED_PICK_NOTICE_KEY);
}

export function markRelatedPickNoticeSeen(storage: AnnotationStorage | null = defaultStorage()): void {
  markAnnotationNotice(storage, RELATED_PICK_NOTICE_KEY);
}

export function relatedPickPreviewCount(input: RelatedPickInput): number {
  return normalizeRelatedCandidates(input.candidates).length;
}
