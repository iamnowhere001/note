/**
 * 周记批注（L2，ADR-0034）：跨卡「看见 + 一问」的独立内核。
 * - 不复用单卡批注的 prompt / 输出契约 / 缓存命名空间；
 * - 只发送一周内最多 8 条笔记的前 160 字片段 + 确定性摘要，不发送笔记 id、整库或其它周；
 * - 缓存 `note.annot.week.v1.<weekKey>.<hash>`，键覆盖该周全量笔记，编辑/删卡/换周即失配。
 * 纯逻辑，不联网、不读 React；实际请求在 api/llm.ts 的 requestWeeklyAnnotation。
 */
import { WEEKLY_ANNOTATION_PROMPT } from '../../design/weeklyAnnotationPrompt.ts';
import { stripReasoningText } from './llm.ts';
import {
  clampAnnotationText,
  hashText,
  isAnnotationEligible,
  isSilenceReply,
  type AnnotationLine,
  type AnnotationPrompt,
  type AnnotationResult,
} from './annotation.ts';
import {
  buildAnnotationLine,
  cleanAnnotationLine,
  defaultAnnotationStorage,
  markAnnotationNotice,
  normalizeModelName,
  readAnnotationEntry,
  readAnnotationNotice,
  removeAnnotationEntry,
  stripWrappingQuotes,
  writeAnnotationEntry,
  type AnnotationStorage,
  type EntryTextValidator,
} from './annotationStore.ts';

export const WEEKLY_ANNOTATION_CACHE_PREFIX = 'note.annot.week.v1.';
export const WEEKLY_ANNOTATION_CACHE_MAX = 24;
export const WEEKLY_ANNOTATION_MAX_CARDS = 8;
export const WEEKLY_ANNOTATION_CARD_MAX = 160;
export const WEEKLY_ANNOTATION_TEXT_MAX = 120;
export const WEEKLY_ANNOTATION_MIN_CHARS = 12;
export const WEEKLY_ANNOTATION_MIN_CARDS = 2;
export const WEEKLY_ANNOTATION_TAG_MAX = 5;
export const WEEKLY_ANNOTATION_NOTICE_KEY = 'note.llm.notice.week.v1';

export interface WeeklyAnnotationCard {
  id: string;
  content: string;
  createdAt: number;
}

export interface WeeklyAnnotationInput {
  /** 周键（如 2026-03-16），进入缓存键 */
  weekKey: string;
  /** 周区间标签（用于 user 消息，如 3月16日–3月22日） */
  rangeLabel: string;
  /** 这一周的笔记总数（含短卡；仅用于摘要与预览） */
  weekNoteCount: number;
  activeDays: number;
  /** 活跃标签名（内部截到前 5 个） */
  tags: readonly string[];
  /** 这一周的全部活跃笔记（用于选片段与缓存哈希） */
  cards: readonly WeeklyAnnotationCard[];
  /** 「换一条」时附带的上一条批注 */
  previousAnnotation?: string | null;
}

export interface WeeklyCardSnippet {
  label: string;
  text: string;
}

export type WeeklyAnnotationLine = AnnotationLine;
export type WeeklyAnnotationPrompt = AnnotationPrompt;
export type WeeklyAnnotationResult = AnnotationResult;

const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;

function defaultStorage(): AnnotationStorage | null {
  return defaultAnnotationStorage();
}

function byTimeThenId(a: WeeklyAnnotationCard, b: WeeklyAnnotationCard): number {
  return a.createdAt - b.createdAt || a.id.localeCompare(b.id);
}

/** 选片段：按时间升序，最多 8 条；超过时等距取首尾与中段；每条只取前 160 字 */
export function selectWeeklyCardSnippets(cards: readonly WeeklyAnnotationCard[]): WeeklyCardSnippet[] {
  const sorted = [...cards].filter((c) => c.content.trim().length > 0).sort(byTimeThenId);
  let picked = sorted;
  if (sorted.length > WEEKLY_ANNOTATION_MAX_CARDS) {
    picked = [];
    let last = -1;
    for (let i = 0; i < WEEKLY_ANNOTATION_MAX_CARDS; i += 1) {
      let idx = Math.round((i * (sorted.length - 1)) / (WEEKLY_ANNOTATION_MAX_CARDS - 1));
      if (idx <= last) idx = Math.min(sorted.length - 1, last + 1);
      picked.push(sorted[idx]!);
      last = idx;
    }
  }
  return picked.map((card) => {
    const d = new Date(card.createdAt);
    const label = `${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAY_LABELS[d.getDay()]}`;
    return { label, text: clipWeeklyCard(card.content) };
  });
}

/** 单条笔记片段：去首尾空白，超过 160 字只取前 159 字 + 省略号 */
export function clipWeeklyCard(content: string, max = WEEKLY_ANNOTATION_CARD_MAX): string {
  const text = content.trim();
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

function weeklyTags(tags: readonly string[]): string[] {
  const out: string[] = [];
  for (const tag of tags) {
    const name = tag.trim();
    if (name.length > 0 && !out.includes(name)) out.push(name);
    if (out.length >= WEEKLY_ANNOTATION_TAG_MAX) break;
  }
  return out;
}

function sortedCards(cards: readonly WeeklyAnnotationCard[]): WeeklyAnnotationCard[] {
  return [...cards].sort(byTimeThenId);
}

/** 周记批注缓存键：周键 + 该周全量笔记（id 与正文）哈希；编辑/删卡/换周自然失配 */
export function weeklyAnnotationCacheKey(input: WeeklyAnnotationInput): string {
  const body = sortedCards(input.cards)
    .map((c) => `${c.id}:${c.content}`)
    .join('\n');
  return `${WEEKLY_ANNOTATION_CACHE_PREFIX}${input.weekKey}.${hashText(body).toString(36)}`;
}

/** 资格：至少 2 条正文去空白 ≥8 字的笔记；空周/单卡周请用笔记自身批注 */
export function isWeeklyAnnotationEligible(input: WeeklyAnnotationInput): boolean {
  return input.cards.filter((c) => isAnnotationEligible(c.content)).length >= WEEKLY_ANNOTATION_MIN_CARDS;
}

/** 发送摘要（预览用）：总条数、实际取片段条数、标签数、单卡上限 */
export function weeklyAnnotationSendSummary(input: WeeklyAnnotationInput): {
  total: number;
  cards: number;
  tags: number;
  cardMax: number;
} {
  return {
    total: input.weekNoteCount,
    cards: selectWeeklyCardSnippets(input.cards).length,
    tags: weeklyTags(input.tags).length,
    cardMax: WEEKLY_ANNOTATION_CARD_MAX,
  };
}

/** 组装周记批注请求：只带本周摘要与有限笔记片段 + 可选上一条批注 */
export function buildWeeklyAnnotationPrompt(input: WeeklyAnnotationInput): WeeklyAnnotationPrompt {
  const P = WEEKLY_ANNOTATION_PROMPT;
  const snippets = selectWeeklyCardSnippets(input.cards);
  const tags = weeklyTags(input.tags);
  const lines: string[] = [
    `${P.weekLabel}（${input.rangeLabel}）：共 ${input.weekNoteCount} 条笔记，写了 ${input.activeDays} 天`,
  ];
  if (tags.length > 0) lines.push(`${P.tagLabel}：${tags.map((t) => `#${t}`).join('、')}`);
  lines.push('');
  lines.push(
    `${P.cardsLabel}（共 ${input.weekNoteCount} 条，按时间取 ${snippets.length} 条，每条只取前 ${WEEKLY_ANNOTATION_CARD_MAX} 字）：`,
  );
  lines.push('<<<');
  for (const s of snippets) lines.push(`${s.label}：${s.text}`);
  lines.push('>>>');
  const prev = input.previousAnnotation?.trim() ?? '';
  if (prev.length > 0) {
    lines.push('');
    lines.push(P.againLabel);
    lines.push(`「${clampWeeklyAnnotationText(prev)}」`);
  }
  return { system: P.system, user: lines.join('\n') };
}

/** 周记批注必须两句：「看见」句 + 以问号结尾的「一问」句；单句提问不算 */
export function looksLikeWeeklyNote(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < WEEKLY_ANNOTATION_MIN_CHARS) return false;
  const withoutTrail = trimmed.replace(/[。.]+$/, '');
  if (!/[？?]$/.test(withoutTrail)) return false;
  const questionMark = withoutTrail.slice(-1);
  const beforeQuestion = withoutTrail.slice(0, withoutTrail.lastIndexOf(questionMark));
  return /[。！!；;]/.test(beforeQuestion);
}

/** 限长：超过 120 字时优先截到限内最后一个问号并保住「看见 + 一问」；否则按既有标点截断 */
export function clampWeeklyAnnotationText(text: string, max = WEEKLY_ANNOTATION_TEXT_MAX): string {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  const slice = trimmed.slice(0, max);
  let lastQuestion = -1;
  for (const m of slice.matchAll(/[？?]/g)) lastQuestion = m.index ?? -1;
  if (lastQuestion >= Math.floor(max / 2)) {
    const candidate = slice.slice(0, lastQuestion + 1).trim();
    if (looksLikeWeeklyNote(candidate)) return candidate;
  }
  // 问句在限长之后：保留最后一句提问，把「看见」压到限内并补省略号与句号
  const fullQ = Math.max(trimmed.lastIndexOf('？'), trimmed.lastIndexOf('?'));
  if (fullQ > 0) {
    const obs = trimmed.slice(0, fullQ);
    let boundary = -1;
    for (const m of obs.matchAll(/[。！!；;]/g)) boundary = m.index ?? -1;
    if (boundary >= 0) {
      const question = trimmed.slice(boundary + 1, fullQ + 1).trim();
      const budget = max - question.length - 2;
      if (question.length > 0 && budget >= WEEKLY_ANNOTATION_MIN_CHARS) {
        const head = trimmed.slice(0, boundary + 1).trim().slice(0, budget).trimEnd();
        const candidate = `${head}…。${question}`;
        if (candidate.length <= max && looksLikeWeeklyNote(candidate)) return candidate;
      }
    }
  }
  return clampAnnotationText(trimmed, max);
}

function collectWeeklyText(raw: string): string {
  const cleaned = stripReasoningText(raw);
  const parts: string[] = [];
  for (const source of cleaned.split(/\r?\n/)) {
    const line = cleanAnnotationLine(source, true);
    if (line.length === 0) continue;
    parts.push(line);
    // 已经收束到问句就停：忽略模型在批注之后附带的解释行
    if (parts.length > 1 && /[？?][」”"']?$/.test(line)) break;
  }
  return stripWrappingQuotes(parts.join(''));
}

/** 输出契约：去思考块/列表/前缀/引号 → 多行拼成一段 → 沉默词 → 限长 → 两句校验；不通过判 invalid_output */
export function parseWeeklyAnnotationReply(raw: string, fallbackModel: string | null = null): WeeklyAnnotationParse {
  const joined = collectWeeklyText(raw);
  if (joined.length === 0) return { status: 'error', code: 'invalid_output' };
  if (isSilenceReply(joined)) return { status: 'silence' };
  const text = clampWeeklyAnnotationText(joined);
  if (!looksLikeWeeklyNote(text)) return { status: 'error', code: 'invalid_output' };
  const model = normalizeModelName(fallbackModel);
  return { status: 'ok', text, model };
}

export type WeeklyAnnotationParse =
  | { status: 'ok'; text: string; model: string | null }
  | { status: 'silence' }
  | { status: 'error'; code: 'invalid_output' };

const validWeeklyEntryText: EntryTextValidator = (value) => {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (text.length === 0 || text.length > WEEKLY_ANNOTATION_TEXT_MAX) return null;
  if (!looksLikeWeeklyNote(text)) return null;
  return text;
};

/** 读取当前周快照的周记批注；键失配、结构不合法或存储异常一律返回 null */
export function readWeeklyAnnotation(
  input: WeeklyAnnotationInput,
  storage: AnnotationStorage | null = defaultStorage(),
): WeeklyAnnotationLine | null {
  return readAnnotationEntry(storage, weeklyAnnotationCacheKey(input), validWeeklyEntryText);
}

/** 写入周记缓存：同一周只留最新快照；周记缓存独立最多 24 条按 at 淘汰最旧；失败仍返回本次结果 */
export function writeWeeklyAnnotation(
  input: WeeklyAnnotationInput,
  entry: { text: string; model?: string; at?: number },
  storage: AnnotationStorage | null = defaultStorage(),
): WeeklyAnnotationLine | null {
  const line = buildAnnotationLine(entry, validWeeklyEntryText);
  return writeAnnotationEntry(
    storage,
    {
      key: weeklyAnnotationCacheKey(input),
      namespacePrefix: WEEKLY_ANNOTATION_CACHE_PREFIX,
      ownPrefixes: [`${WEEKLY_ANNOTATION_CACHE_PREFIX}${input.weekKey}.`],
      max: WEEKLY_ANNOTATION_CACHE_MAX,
    },
    line,
  );
}

/** 清除当前周快照的那一条周记批注 */
export function removeWeeklyAnnotation(
  input: WeeklyAnnotationInput,
  storage: AnnotationStorage | null = defaultStorage(),
): boolean {
  return removeAnnotationEntry(storage, weeklyAnnotationCacheKey(input));
}

/** 周记批注首次发送预览是否已确认（独立一档，每台设备一次） */
export function weeklyAnnotationNoticeSeen(storage: AnnotationStorage | null = defaultStorage()): boolean {
  return readAnnotationNotice(storage, WEEKLY_ANNOTATION_NOTICE_KEY);
}

export function markWeeklyAnnotationNoticeSeen(storage: AnnotationStorage | null = defaultStorage()): void {
  markAnnotationNotice(storage, WEEKLY_ANNOTATION_NOTICE_KEY);
}