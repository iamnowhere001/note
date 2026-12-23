/**
 * 「大模型批注」内核（ADR-0033）：提示词 v2（四类问法 + 质量标尺 + 沉默哨兵）、输出契约、
 * 最小片段截断、缓存 v2（含提示词版本 / 同卡旧哈希清理 / 100 条淘汰）与首次发送预览状态。
 * 纯逻辑，不联网、不读 React；实际请求在 api/llm.ts 的 requestAnnotation。
 */
import { ANNOTATION_PROMPT } from '../../design/annotationCopy.ts';
import { ANNOTATION_PAIR_PROMPT } from '../../design/annotationPairPrompt.ts';
import type { LlmErrorCode } from '../../design/llmCopy.ts';
import { stripReasoningText } from './llm.ts';

export const ANNOTATION_PROMPT_VERSION = 2;
export const ANNOTATION_CACHE_PREFIX = 'note.annot.v2.';
/** 对读批注独立命名空间：不覆盖单卡批注，仍以 ANNOTATION_CACHE_PREFIX 开头（计入 100 条上限、可被设置页清除） */
export const ANNOTATION_PAIR_CACHE_PREFIX = `${ANNOTATION_CACHE_PREFIX}pair.`;
export const ANNOTATION_CACHE_MAX = 100;
export const ANNOTATION_CONTENT_MAX = 1200;
export const ANNOTATION_CONTENT_HEAD = 800;
export const ANNOTATION_CONTENT_TAIL = 400;
export const ANNOTATION_PREV_MAX = 240;
export const ANNOTATION_PAIR_MAX = 800;
export const ANNOTATION_TEXT_MAX = 60;
export const ANNOTATION_MIN_CHARS = 8;
export const ANNOTATION_CLUE_MAX = 3;
export const ANNOTATION_NOTICE_KEY = 'note.llm.notice.v1';

const CONTENT_MIDDLE = '\n……（中略）……\n';

export interface AnnotationInput {
  noteId: string;
  content: string;
  ageDays: number;
  sharedClues?: readonly string[];
  sharedTags?: readonly string[];
  prevContent?: string | null;
  /** 对读批注（M56-01）：相关卡 id、正文与相关度；三者齐备时走「只读类」对读提示词与独立缓存键 */
  pairNoteId?: string;
  pairContent?: string | null;
  pairRelation?: number | null;
  /** 「再问一句」时附带的上一句批注：要求模型换一个角度 */
  previousAnnotation?: string | null;
}

export interface AnnotationLine {
  text: string;
  model?: string;
  at: number;
}

export interface AnnotationPrompt {
  system: string;
  user: string;
}

export type AnnotationReply =
  | { status: 'ok'; text: string; model: string | null }
  | { status: 'silence' }
  | { status: 'error'; code: 'invalid_output' };

export type AnnotationResult =
  | { status: 'ok'; annotation: AnnotationLine }
  | { status: 'silence' }
  | { status: 'error'; code: LlmErrorCode };

export interface AnnotationStorage {
  getItem(key: string): string | null;
  setItem?(key: string, value: string): void;
  removeItem?(key: string): void;
  key?(index: number): string | null;
  readonly length?: number;
}

function defaultStorage(): AnnotationStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** FNV-1a 32 位：缓存键与确定性计算共用（零依赖） */
export function hashText(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** 缓存键：卡片 id + 当前正文哈希；提示词版本写在缓存前缀里（v2） */
export function annotationCacheKey(noteId: string, content: string): string {
  return `${ANNOTATION_CACHE_PREFIX}${noteId}.${hashText(content).toString(36)}`;
}

/** 对读缓存键：本卡 id + 相关卡 id + 两卡正文哈希；同一对卡换正文即失配，换相关卡互不影响 */
export function pairAnnotationCacheKey(
  noteId: string,
  content: string,
  pairNoteId: string,
  pairContent: string,
): string {
  return `${ANNOTATION_PAIR_CACHE_PREFIX}${noteId}.${pairNoteId}.${hashText(`${content}\n${pairContent}`).toString(36)}`;
}

/** 是否是对读批注输入（相关卡 id + 非空正文，且不能是同一张卡） */
export function isPairAnnotationInput(input: AnnotationInput): boolean {
  const pairId = typeof input.pairNoteId === 'string' ? input.pairNoteId.trim() : '';
  const pairContent = typeof input.pairContent === 'string' ? input.pairContent.trim() : '';
  return pairId.length > 0 && pairContent.length > 0 && pairId !== input.noteId;
}

/** 当前输入对应的缓存键（单卡或对读） */
export function annotationKeyFor(input: AnnotationInput): string {
  if (isPairAnnotationInput(input)) {
    return pairAnnotationCacheKey(input.noteId, input.content, input.pairNoteId ?? '', input.pairContent ?? '');
  }
  return annotationCacheKey(input.noteId, input.content);
}

/** 去空白后是否够长到值得批注（太短的卡片不显示入口，也不发请求） */
export function isAnnotationEligible(content: string): boolean {
  return content.replace(/\s+/g, '').length >= ANNOTATION_MIN_CHARS;
}

/** 输入整体是否可批注：对读时两张卡都要够长 */
export function isAnnotationInputEligible(input: AnnotationInput): boolean {
  if (!isAnnotationEligible(input.content)) return false;
  if (isPairAnnotationInput(input)) return isAnnotationEligible(input.pairContent ?? '');
  return true;
}

/** 对读卡片最小片段：每张只取前 800 字（不拼接中略，严格 ≤ 800） */
export function clipPairContent(content: string, max = ANNOTATION_PAIR_MAX): string {
  return content.trim().slice(0, max);
}

/** 当前卡片最小片段：≤ 1200 字原样；超过取前 800 + 中略 + 后 400（总长 ≤ 1200） */
export function clipAnnotationContent(content: string, max = ANNOTATION_CONTENT_MAX): string {
  const text = content.trim();
  if (text.length <= max) return text;
  const head = text.slice(0, ANNOTATION_CONTENT_HEAD);
  const tailCount = Math.max(0, max - ANNOTATION_CONTENT_HEAD - CONTENT_MIDDLE.length);
  const tail = tailCount > 0 ? text.slice(-tailCount) : '';
  return `${head}${CONTENT_MIDDLE}${tail}`;
}

function clueList(input: AnnotationInput): { clues: readonly string[]; tags: readonly string[] } {
  const clues = (input.sharedClues ?? []).map((c) => c.trim()).filter((c) => c.length > 0).slice(0, ANNOTATION_CLUE_MAX);
  const tags = (input.sharedTags ?? []).map((t) => t.trim()).filter((t) => t.length > 0).slice(0, ANNOTATION_CLUE_MAX);
  return { clues, tags };
}

export interface AnnotationSendSummary {
  chars: number;
  hasPrev: boolean;
  clues: number;
  /** 对读批注：相关卡截断后的字数 */
  pairChars?: number;
  /** 对读批注：相关度百分比 */
  relation?: number;
}

/** 首次发送预览用：实际发送的片段概要（字数 = 截断后的当前卡片字数；对读时附两卡字数与相关度） */
export function annotationSendSummary(input: AnnotationInput): AnnotationSendSummary {
  const { clues, tags } = clueList(input);
  if (isPairAnnotationInput(input)) {
    const current = clipPairContent(input.content);
    const pair = clipPairContent(input.pairContent ?? '');
    const relation = validRelation(input.pairRelation);
    return {
      chars: current.length,
      hasPrev: false,
      clues: tags.length,
      pairChars: pair.length,
      ...(relation === null ? {} : { relation }),
    };
  }
  const content = clipAnnotationContent(input.content);
  const prev = (input.prevContent ?? '').trim();
  return { chars: content.length, hasPrev: prev.slice(0, ANNOTATION_PREV_MAX).length > 0, clues: clues.length + tags.length };
}

function validRelation(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.round(Math.min(100, Math.max(0, value)));
}

/** 请求模板 v2（纯函数）：卡片 + 可选上一张/共享线索/上一句批注；每一段都按常量截断
 *  对读模式（M56-01）：只用「只读类」system prompt；两张卡各 ≤ 800 字 + 共同标签 + 相关度；不带 sharedClues/上一张 */
export function buildAnnotationPrompt(input: AnnotationInput): AnnotationPrompt {
  const age = input.ageDays <= 0 ? ANNOTATION_PROMPT.todayLabel : `写于 ${input.ageDays} ${ANNOTATION_PROMPT.daySuffix}`;
  const previous = (input.previousAnnotation ?? '').trim().slice(0, ANNOTATION_TEXT_MAX);
  if (isPairAnnotationInput(input)) {
    const lines: string[] = [
      `${ANNOTATION_PROMPT.cardLabel}（${age}）：`,
      '<<<',
      clipPairContent(input.content),
      '>>>',
      '',
      ANNOTATION_PAIR_PROMPT.pairLabel,
      '<<<',
      clipPairContent(input.pairContent ?? ''),
      '>>>',
    ];
    const tags = clueList(input).tags;
    const relation = validRelation(input.pairRelation);
    const clues: string[] = [];
    if (tags.length > 0) clues.push(`${ANNOTATION_PAIR_PROMPT.tagLabel}：${tags.map((t) => `#${t}`).join('、')}`);
    if (relation !== null) clues.push(`${ANNOTATION_PAIR_PROMPT.relationLabel}：${relation}%`);
    if (clues.length > 0) lines.push('', clues.join('；'));
    if (previous.length > 0) lines.push('', ANNOTATION_PROMPT.againLabel, `「${previous}」`);
    return { system: ANNOTATION_PAIR_PROMPT.system, user: lines.join('\n') };
  }
  const lines: string[] = [`${ANNOTATION_PROMPT.cardLabel}（${age}）：`, '<<<', clipAnnotationContent(input.content), '>>>'];
  const prev = (input.prevContent ?? '').trim();
  if (prev.length > 0) {
    lines.push('', ANNOTATION_PROMPT.prevLabel, '<<<', prev.slice(0, ANNOTATION_PREV_MAX), '>>>');
  }
  const { clues, tags } = clueList(input);
  if (clues.length > 0 || tags.length > 0) {
    const items = [...clues.map((c) => `「${c}」`), ...tags.map((t) => `#${t}`)];
    lines.push('', `${ANNOTATION_PROMPT.clueLabel}：${items.join('、')}`);
  }
  if (previous.length > 0) {
    lines.push('', ANNOTATION_PROMPT.againLabel, `「${previous}」`);
  }
  return { system: ANNOTATION_PROMPT.system, user: lines.join('\n') };
}

const SILENCE_WORDS = new Set(['无', '没有', 'none']);

/** 沉默哨兵：整行只有「无 / 没有 / NONE」（容忍标点与大小写） */
export function isSilenceReply(line: string): boolean {
  const normalized = line.replace(/[\s。.!！~～]/g, '').toLowerCase();
  return SILENCE_WORDS.has(normalized);
}

/** 问句校验：以问号结尾，或含明显疑问词；陈述句/建议/夸奖不算批注 */
export function looksLikeQuestion(text: string): boolean {
  const t = text.trim();
  if (t.length === 0) return false;
  if (/[？?]\s*$/.test(t)) return true;
  return /(是否|吗|呢|为什么|为何|怎么|怎样|如何|哪|谁|几|多少|什么|能不能|可不可以|要不要|算不算|有没有)/.test(t);
}

/** 限长：优先截到限内最后一个问号/句号；找不到才硬截并去掉首尾空白 */
export function clampAnnotationText(text: string, max = ANNOTATION_TEXT_MAX): string {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  const slice = trimmed.slice(0, max);
  let lastEnd = -1;
  for (const m of slice.matchAll(/[？?。！!]/g)) lastEnd = m.index ?? -1;
  if (lastEnd >= Math.floor(max / 3)) return slice.slice(0, lastEnd + 1).trim();
  return slice.trim();
}

const WRAPPING_QUOTES: ReadonlyArray<[string, string]> = [
  ['「', '」'],
  ['“', '”'],
  ['"', '"'],
  ["'", "'"],
];

function firstAnnotationLine(raw: string): string {
  const cleaned = stripReasoningText(raw);
  for (const source of cleaned.split(/\r?\n/)) {
    let line = source.trim();
    if (line.length === 0) continue;
    line = line.replace(/^[-*•]\s*/, '').replace(/^批注\s*[：:]\s*/, '').trim();
    if (line.length === 0) continue;
    for (const [open, close] of WRAPPING_QUOTES) {
      if (line.length > open.length + close.length && line.startsWith(open) && line.endsWith(close)) {
        line = line.slice(open.length, line.length - close.length).trim();
        break;
      }
    }
    if (line.length > 0) return line;
  }
  return '';
}

/** 输出契约：去思考块 → 首行 → 去前缀/引号 → 沉默词 → 问句校验 → 限长；非问句判为 invalid_output */
export function parseAnnotationReply(raw: string, fallbackModel: string | null = null): AnnotationReply {
  const line = firstAnnotationLine(raw);
  if (line.length === 0) return { status: 'error', code: 'invalid_output' };
  if (isSilenceReply(line)) return { status: 'silence' };
  const text = clampAnnotationText(line);
  if (!looksLikeQuestion(text)) return { status: 'error', code: 'invalid_output' };
  const model = typeof fallbackModel === 'string' && fallbackModel.trim().length > 0 ? fallbackModel.trim().slice(0, 40) : null;
  return { status: 'ok', text, model };
}

function validEntryText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (text.length === 0 || text.length > ANNOTATION_TEXT_MAX) return null;
  if (!looksLikeQuestion(text)) return null;
  return text;
}

function readEntryAt(storage: AnnotationStorage | null, key: string): AnnotationLine | null {
  try {
    const raw = storage?.getItem(key) ?? null;
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const obj = parsed as Record<string, unknown>;
    const text = validEntryText(obj.text);
    if (text === null) return null;
    const at = typeof obj.at === 'number' && Number.isFinite(obj.at) ? obj.at : 0;
    const model = typeof obj.model === 'string' && obj.model.trim().length > 0 ? obj.model.trim().slice(0, 40) : undefined;
    return model ? { text, model, at } : { text, at };
  } catch {
    return null;
  }
}

/** 读取当前卡片 + 当前正文哈希的批注；结构不合法、过期或存储异常一律返回 null */
export function readAnnotation(
  noteId: string,
  content: string,
  storage: AnnotationStorage | null = defaultStorage(),
): AnnotationLine | null {
  return readEntryAt(storage, annotationCacheKey(noteId, content));
}

/** 按输入读取批注：单卡共用一个槽位，对读用独立槽位；关闭总开关由调用方拦截 */
export function readAnnotationForInput(
  input: AnnotationInput,
  storage: AnnotationStorage | null = defaultStorage(),
): AnnotationLine | null {
  return readEntryAt(storage, annotationKeyFor(input));
}

function eachCacheKey(storage: AnnotationStorage | null): string[] {
  if (!storage || typeof storage.key !== 'function' || typeof storage.length !== 'number') return [];
  const keys: string[] = [];
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key && key.startsWith(ANNOTATION_CACHE_PREFIX)) keys.push(key);
    }
  } catch {
    return [];
  }
  return keys;
}

function entryTimestamp(storage: AnnotationStorage, key: string): number {
  try {
    const raw = storage.getItem(key);
    if (!raw) return 0;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return 0;
    const at = (parsed as Record<string, unknown>).at;
    return typeof at === 'number' && Number.isFinite(at) ? at : 0;
  } catch {
    return 0;
  }
}

function safeRemove(storage: AnnotationStorage, key: string): boolean {
  if (typeof storage.removeItem !== 'function') return false;
  try {
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

function writeEntryAt(
  key: string,
  ownPrefixes: readonly string[],
  entry: { text: string; model?: string; at?: number },
  storage: AnnotationStorage | null,
): AnnotationLine | null {
  const text = validEntryText(entry.text);
  if (text === null) return null;
  const model = typeof entry.model === 'string' && entry.model.trim().length > 0 ? entry.model.trim().slice(0, 40) : undefined;
  const at = typeof entry.at === 'number' && Number.isFinite(entry.at) ? entry.at : Date.now();
  const line: AnnotationLine = model ? { text, model, at } : { text, at };
  if (!storage || typeof storage.setItem !== 'function') return line;
  const existing = eachCacheKey(storage);
  // 同一格子换了正文：旧哈希的批注立即作废，不在本机留副本（单卡与对读各自维持一格）
  for (const other of existing) {
    if (other !== key && ownPrefixes.some((p) => other.startsWith(p))) safeRemove(storage, other);
  }
  // 全局上限（单卡 + 对读合计）：保留当前键，其余按 at 最旧淘汰
  const others = existing.filter((k) => k !== key && !ownPrefixes.some((p) => k.startsWith(p)));
  if (others.length >= ANNOTATION_CACHE_MAX) {
    const sorted = others.map((k) => ({ key: k, at: entryTimestamp(storage, k) })).sort((a, b) => a.at - b.at);
    const overflow = sorted.length - (ANNOTATION_CACHE_MAX - 1);
    for (let i = 0; i < overflow; i += 1) safeRemove(storage, sorted[i]!.key);
  }
  try {
    storage.setItem(key, JSON.stringify({ text, at, ...(model ? { model } : {}) }));
  } catch {
    // 写入失败不影响本次展示，只是不落缓存
  }
  return line;
}

/** 写入缓存：同卡只保留最新正文的批注；全局最多 100 条按 at 淘汰最旧；存储异常仍返回本次批注 */
export function writeAnnotation(
  noteId: string,
  content: string,
  entry: { text: string; model?: string; at?: number },
  storage: AnnotationStorage | null = defaultStorage(),
): AnnotationLine | null {
  return writeEntryAt(
    annotationCacheKey(noteId, content),
    [`${ANNOTATION_CACHE_PREFIX}${noteId}.`],
    entry,
    storage,
  );
}

/** 按输入写入批注：对读写独立命名空间（同一对卡只留最新正文，不影响该卡的单卡批注） */
export function writeAnnotationForInput(
  input: AnnotationInput,
  entry: { text: string; model?: string; at?: number },
  storage: AnnotationStorage | null = defaultStorage(),
): AnnotationLine | null {
  if (!isPairAnnotationInput(input)) return writeAnnotation(input.noteId, input.content, entry, storage);
  const pairId = input.pairNoteId ?? '';
  return writeEntryAt(
    pairAnnotationCacheKey(input.noteId, input.content, pairId, input.pairContent ?? ''),
    [`${ANNOTATION_PAIR_CACHE_PREFIX}${input.noteId}.${pairId}.`],
    entry,
    storage,
  );
}

function removeKeyAt(key: string, storage: AnnotationStorage | null): boolean {
  if (!storage) return false;
  try {
    if (storage.getItem(key) === null) return false;
  } catch {
    return false;
  }
  return safeRemove(storage, key);
}

/** 清除当前卡片当前正文的那一条批注 */
export function removeAnnotation(
  noteId: string,
  content: string,
  storage: AnnotationStorage | null = defaultStorage(),
): boolean {
  return removeKeyAt(annotationCacheKey(noteId, content), storage);
}

/** 按输入清除当前那一条批注（单卡或当前这一对卡） */
export function removeAnnotationForInput(
  input: AnnotationInput,
  storage: AnnotationStorage | null = defaultStorage(),
): boolean {
  return removeKeyAt(annotationKeyFor(input), storage);
}

/** 清除某张卡片的全部批注版本（单卡 + 本卡与任一相关卡的对读）；删除卡片时尽力调用 */
export function removeAnnotationsForNote(
  noteId: string,
  storage: AnnotationStorage | null = defaultStorage(),
): number {
  if (!storage) return 0;
  const singlePrefix = `${ANNOTATION_CACHE_PREFIX}${noteId}.`;
  const pairOwnPrefix = `${ANNOTATION_PAIR_CACHE_PREFIX}${noteId}.`;
  let removed = 0;
  for (const key of eachCacheKey(storage)) {
    let hit = key.startsWith(singlePrefix) || key.startsWith(pairOwnPrefix);
    if (!hit && key.startsWith(ANNOTATION_PAIR_CACHE_PREFIX)) {
      const parts = key.slice(ANNOTATION_PAIR_CACHE_PREFIX.length).split('.');
      if (parts.length >= 3 && parts[1] === noteId) hit = true;
    }
    if (hit && safeRemove(storage, key)) removed += 1;
  }
  return removed;
}

/** 首次发送预览是否已确认过（每台设备只拦一次） */
export function annotationNoticeSeen(storage: AnnotationStorage | null = defaultStorage()): boolean {
  try {
    return storage?.getItem(ANNOTATION_NOTICE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markAnnotationNoticeSeen(storage: AnnotationStorage | null = defaultStorage()): void {
  try {
    storage?.setItem?.(ANNOTATION_NOTICE_KEY, '1');
  } catch {
    // 写不进去就下次再提示一次，不影响功能
  }
}