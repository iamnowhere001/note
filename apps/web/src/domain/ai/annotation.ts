/**
 * 「大模型批注」内核（ADR-0033 / M104-05）：提示词 v3（四类问法 + 质量标尺 + 沉默哨兵 + 视角取向段）、输出契约、
 * 最小片段截断、缓存 v3（键含视角与来路；同槽位旧哈希清理 / 100 条淘汰）与首次发送预览状态。
 * 纯逻辑，不联网、不读 React；实际请求在 api/llm.ts 的 requestAnnotation。
 */
import { ANNOTATION_LENS_PROMPT, ANNOTATION_PROMPT } from '../../design/annotationCopy.ts';
import { ANNOTATION_PAIR_PROMPT } from '../../design/annotationPairPrompt.ts';
import type { LlmErrorCode } from '../../design/llmCopy.ts';
import { stripReasoningText } from './llm.ts';
import {
  ANNOTATION_CACHE_PREFIX,
  ANNOTATION_PAIR_CACHE_PREFIX,
  annotationCacheKey,
  annotationEdgeCue,
  annotationKeyFor,
  annotationLensOf,
  annotationSlotPrefix,
  isPairAnnotationInput,
  pairAnnotationCacheKey,
  type AnnotationLens,
} from './annotationKeys.ts';
import {
  buildAnnotationLine,
  cleanAnnotationLine,
  defaultAnnotationStorage,
  eachStorageKeys,
  markAnnotationNotice,
  normalizeModelName,
  readAnnotationEntry,
  readAnnotationNotice,
  removeAnnotationEntry,
  removeStorageKey,
  writeAnnotationEntry,
  type AnnotationLine,
  type AnnotationStorage,
  type EntryTextValidator,
} from './annotationStore.ts';

export {
  ANNOTATION_CACHE_PREFIX,
  ANNOTATION_LENSES,
  ANNOTATION_PAIR_CACHE_PREFIX,
  annotationCacheKey,
  annotationEdgeCue,
  annotationKeyFor,
  annotationLensOf,
  annotationSlotPrefix,
  hashText,
  isAnnotationLens,
  isPairAnnotationInput,
  pairAnnotationCacheKey,
} from './annotationKeys.ts';
export type { AnnotationLens } from './annotationKeys.ts';
export type { AnnotationLine, AnnotationStorage } from './annotationStore.ts';

export const ANNOTATION_PROMPT_VERSION = 3;
/** 对读批注独立命名空间：不覆盖单卡批注，仍以 ANNOTATION_CACHE_PREFIX 开头（计入 100 条上限、可被设置页清除） */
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
  /** 批注视角（M104-05）：提问 / 盲点 / 行动 / 连接；只对单卡生效，对读忽略；缺省按提问 */
  lens?: AnnotationLens;
}

export interface AnnotationPrompt {
  system: string;
  user: string;
}

export type AnnotationReply =
  | { status: 'ok'; text: string; model: string | null }
  | { status: 'silence' }
  | { status: 'error'; code: 'invalid_output' };

export type AnnotationResultOf<Line extends AnnotationLine = AnnotationLine> =
  | { status: 'ok'; annotation: Line }
  | { status: 'silence' }
  | { status: 'error'; code: LlmErrorCode };

export type AnnotationResult = AnnotationResultOf<AnnotationLine>;

function defaultStorage(): AnnotationStorage | null {
  return defaultAnnotationStorage();
}

/** 去空白后是否够长到值得批注（太短的笔记不显示入口，也不发请求） */
export function isAnnotationEligible(content: string): boolean {
  return content.replace(/\s+/g, '').length >= ANNOTATION_MIN_CHARS;
}

/** 输入整体是否可批注：对读时两张卡都要够长 */
export function isAnnotationInputEligible(input: AnnotationInput): boolean {
  if (!isAnnotationEligible(input.content)) return false;
  if (isPairAnnotationInput(input)) return isAnnotationEligible(input.pairContent ?? '');
  return true;
}

/** 对读笔记最小片段：每张只取前 800 字（不拼接中略，严格 ≤ 800） */
export function clipPairContent(content: string, max = ANNOTATION_PAIR_MAX): string {
  return content.trim().slice(0, max);
}

/** 当前笔记最小片段：≤ 1200 字原样；超过取前 800 + 中略 + 后 400（总长 ≤ 1200） */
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

/** 首次发送预览用：实际发送的片段概要（字数 = 截断后的当前笔记字数；对读时附两卡字数与相关度） */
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

/** 请求模板 v2（纯函数）：笔记 + 可选上一张/共享线索/上一句批注；每一段都按常量截断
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
  const lensBlock = ANNOTATION_LENS_PROMPT[annotationLensOf(input)];
  const system = lensBlock.length > 0 ? `${ANNOTATION_PROMPT.system}\n\n${lensBlock}` : ANNOTATION_PROMPT.system;
  return { system, user: lines.join('\n') };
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

function firstAnnotationLine(raw: string): string {
  const cleaned = stripReasoningText(raw);
  for (const source of cleaned.split(/\r?\n/)) {
    const line = cleanAnnotationLine(source);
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
  const model = normalizeModelName(fallbackModel);
  return { status: 'ok', text, model };
}

const validEntryText: EntryTextValidator = (value) => {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (text.length === 0 || text.length > ANNOTATION_TEXT_MAX) return null;
  if (!looksLikeQuestion(text)) return null;
  return text;
};

/** 读取当前笔记 + 当前正文哈希的批注；结构不合法、过期或存储异常一律返回 null */
export function readAnnotation(
  noteId: string,
  content: string,
  storage: AnnotationStorage | null = defaultStorage(),
): AnnotationLine | null {
  return readAnnotationEntry(storage, annotationCacheKey(noteId, content), validEntryText);
}

/** 按输入读取批注：单卡共用一个槽位，对读用独立槽位；关闭总开关由调用方拦截 */
export function readAnnotationForInput(
  input: AnnotationInput,
  storage: AnnotationStorage | null = defaultStorage(),
): AnnotationLine | null {
  return readAnnotationEntry(storage, annotationKeyFor(input), validEntryText);
}

function writeAnnotationAt(
  storage: AnnotationStorage | null,
  key: string,
  ownPrefixes: readonly string[],
  entry: { text: string; model?: string; at?: number },
): AnnotationLine | null {
  const line = buildAnnotationLine(entry, validEntryText);
  return writeAnnotationEntry(
    storage,
    { key, namespacePrefix: ANNOTATION_CACHE_PREFIX, ownPrefixes, max: ANNOTATION_CACHE_MAX },
    line,
  );
}

/** 写入缓存：同卡只保留最新正文的批注；全局最多 100 条按 at 淘汰最旧；存储异常仍返回本次批注 */
export function writeAnnotation(
  noteId: string,
  content: string,
  entry: { text: string; model?: string; at?: number },
  storage: AnnotationStorage | null = defaultStorage(),
  lens: AnnotationLens = 'ask',
): AnnotationLine | null {
  return writeAnnotationAt(
    storage,
    annotationCacheKey(noteId, content, '', lens),
    [annotationSlotPrefix(noteId, '', lens)],
    entry,
  );
}

/** 按输入写入批注：对读写独立命名空间（同一对卡只留最新正文，不影响该卡的单卡批注） */
export function writeAnnotationForInput(
  input: AnnotationInput,
  entry: { text: string; model?: string; at?: number },
  storage: AnnotationStorage | null = defaultStorage(),
): AnnotationLine | null {
  if (!isPairAnnotationInput(input)) {
    const lens = annotationLensOf(input);
    const cue = annotationEdgeCue(input);
    // 同卡同视角同来路只留最新正文的批注；不同视角 / 不同来路各自保留（换视角优先命中缓存）
    const key = annotationCacheKey(input.noteId, input.content, cue, lens);
    return writeAnnotationAt(storage, key, [annotationSlotPrefix(input.noteId, cue, lens)], entry);
  }
  const pairId = input.pairNoteId ?? '';
  return writeAnnotationAt(
    storage,
    pairAnnotationCacheKey(input.noteId, input.content, pairId, input.pairContent ?? ''),
    [`${ANNOTATION_PAIR_CACHE_PREFIX}${input.noteId}.${pairId}.`],
    entry,
  );
}

/** 清除当前笔记当前正文的那一条批注 */
export function removeAnnotation(
  noteId: string,
  content: string,
  storage: AnnotationStorage | null = defaultStorage(),
): boolean {
  return removeAnnotationEntry(storage, annotationCacheKey(noteId, content));
}

/** 按输入清除当前那一条批注（单卡或当前这一对卡） */
export function removeAnnotationForInput(
  input: AnnotationInput,
  storage: AnnotationStorage | null = defaultStorage(),
): boolean {
  return removeAnnotationEntry(storage, annotationKeyFor(input));
}

/** 清除某张笔记的全部批注版本（单卡 + 本卡与任一相关卡的对读）；删除笔记时尽力调用 */
export function removeAnnotationsForNote(
  noteId: string,
  storage: AnnotationStorage | null = defaultStorage(),
): number {
  if (!storage) return 0;
  const singlePrefix = `${ANNOTATION_CACHE_PREFIX}${noteId}.`;
  const pairOwnPrefix = `${ANNOTATION_PAIR_CACHE_PREFIX}${noteId}.`;
  let removed = 0;
  for (const key of eachStorageKeys(storage, ANNOTATION_CACHE_PREFIX)) {
    let hit = key.startsWith(singlePrefix) || key.startsWith(pairOwnPrefix);
    if (!hit && key.startsWith(ANNOTATION_PAIR_CACHE_PREFIX)) {
      const parts = key.slice(ANNOTATION_PAIR_CACHE_PREFIX.length).split('.');
      if (parts.length >= 3 && parts[1] === noteId) hit = true;
    }
    if (hit && removeStorageKey(storage, key)) removed += 1;
  }
  return removed;
}

/** 首次发送预览是否已确认过（每台设备只拦一次） */
export function annotationNoticeSeen(storage: AnnotationStorage | null = defaultStorage()): boolean {
  return readAnnotationNotice(storage, ANNOTATION_NOTICE_KEY);
}

export function markAnnotationNoticeSeen(storage: AnnotationStorage | null = defaultStorage()): void {
  markAnnotationNotice(storage, ANNOTATION_NOTICE_KEY);
}
/** 扫描本机批注缓存里以问号收尾的一问（R8 问句台账；只在总开关开启时由调用方读取，不触发任何请求） */
export function readAnnotationQuestions(
  storage: AnnotationStorage | null = defaultStorage(),
): Array<{ noteId: string; text: string; at: number }> {
  const out: Array<{ noteId: string; text: string; at: number }> = [];
  for (const key of eachStorageKeys(storage, ANNOTATION_CACHE_PREFIX)) {
    const rest = key.slice(ANNOTATION_CACHE_PREFIX.length);
    if (rest.startsWith('pair.')) continue;
    const noteId = rest.split('.')[0];
    if (!noteId) continue;
    const entry = readAnnotationEntry(storage, key, validEntryText);
    if (!entry || !looksLikeQuestion(entry.text)) continue;
    out.push({ noteId, text: entry.text, at: entry.at });
  }
  return out;
}
