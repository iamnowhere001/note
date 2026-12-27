/**
 * 周记批注 v2（M104-05 / ADR-0034 补记）：跨卡「3 个关键词 + 一句拉扯 + 一句提问」的结构化内核。
 * - 独立提示词、独立输出契约（JSON 对象：keywords[3] / tension / question，总长 ≤120 字）与独立缓存命名空间 v2；
 * - 只发送一周内最多 8 条笔记的前 160 字片段 + 确定性摘要，不发送笔记 id、整库或其它周；
 * - 缓存 `note.annot.week.v2.<weekKey>.<hash>`，键覆盖该周全量笔记，编辑 / 删卡 / 换周即失配；旧 v1 不再读取但可清。
 * 纯逻辑，不联网、不读 React；实际请求在 api/llm.ts 的 requestWeeklyAnnotation。
 */
import { WEEKLY_ANNOTATION_PROMPT } from '../../design/weeklyAnnotationPrompt.ts';
import { parseLlmJsonObject } from './llm.ts';
import {
  byTimeThenId,
  cleanWeeklyKeyword,
  dedupeWeeklyTags,
  looksLikeWeeklySilence,
  weeklyCardsHash,
  writeWeeklyCache,
} from './weeklyShared.ts';
import {
  looksLikeQuestion,
  type AnnotationLine,
  type AnnotationPrompt,
  type AnnotationResultOf,
} from './annotation.ts';
import {
  markAnnotationNotice,
  normalizeModelName,
  readAnnotationNotice,
  removeAnnotationEntry,
  type AnnotationStorage,
} from './annotationStore.ts';
import { defaultStorage } from '../common/storage.ts';

export const WEEKLY_ANNOTATION_CACHE_PREFIX = 'note.annot.week.v2.';
export const WEEKLY_ANNOTATION_CACHE_MAX = 24;
export const WEEKLY_ANNOTATION_MAX_CARDS = 8;
export const WEEKLY_ANNOTATION_CARD_MAX = 160;
export const WEEKLY_ANNOTATION_TEXT_MAX = 120;
export const WEEKLY_ANNOTATION_KEYWORDS = 3;
export const WEEKLY_ANNOTATION_KEYWORD_MAX = 8;
export const WEEKLY_ANNOTATION_TENSION_MAX = 60;
export const WEEKLY_ANNOTATION_QUESTION_MAX = 45;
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
  /** 「换一条」时附带的上一条批注（关键词 / 拉扯 / 提问的紧凑文本） */
  previousAnnotation?: string | null;
}

export interface WeeklyCardSnippet {
  label: string;
  text: string;
}

/** 周记批注 v2 的结构化值：text 为兼容旧展示的「拉扯 + 提问」拼合文本 */
export interface WeeklyAnnotationLine extends AnnotationLine {
  keywords: string[];
  tension: string;
  question: string;
}

export interface WeeklyAnnotationEntry {
  keywords: readonly string[];
  tension: string;
  question: string;
  model?: string;
  at?: number;
}

export type WeeklyAnnotationPrompt = AnnotationPrompt;
export type WeeklyAnnotationResult = AnnotationResultOf<WeeklyAnnotationLine>;

export type WeeklyAnnotationParse =
  | { status: 'ok'; keywords: string[]; tension: string; question: string; text: string; model: string | null }
  | { status: 'silence' }
  | { status: 'error'; code: 'invalid_output' };

const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;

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

/** 周记批注缓存键：周键 + 该周全量笔记（id 与正文）哈希；编辑 / 删卡 / 换周自然失配 */
export function weeklyAnnotationCacheKey(input: WeeklyAnnotationInput): string {
  return `${WEEKLY_ANNOTATION_CACHE_PREFIX}${input.weekKey}.${weeklyCardsHash(input.cards)}`;
}

/** 资格：至少 2 条正文去空白 ≥8 字的笔记；空周 / 单卡周请用笔记自身批注 */
export function isWeeklyAnnotationEligible(input: WeeklyAnnotationInput): boolean {
  return input.cards.filter((c) => c.content.replace(/\s+/g, '').length >= 8).length >= WEEKLY_ANNOTATION_MIN_CARDS;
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
    tags: dedupeWeeklyTags(input.tags, WEEKLY_ANNOTATION_TAG_MAX).length,
    cardMax: WEEKLY_ANNOTATION_CARD_MAX,
  };
}

/** 把结构化值拼成「换一条」时回传给模型的紧凑文本（也用于复制 / 调试摘要） */
export function weeklyAnnotationPlainText(value: { keywords: readonly string[]; tension: string; question: string }): string {
  const kw = value.keywords.length > 0 ? `关键词：${value.keywords.join(' / ')}；` : '';
  return `${kw}拉扯：${value.tension}；提问：${value.question}`;
}

/** 组装周记批注请求：只带本周摘要与有限笔记片段 + 可选上一条批注 */
export function buildWeeklyAnnotationPrompt(input: WeeklyAnnotationInput): WeeklyAnnotationPrompt {
  const P = WEEKLY_ANNOTATION_PROMPT;
  const snippets = selectWeeklyCardSnippets(input.cards);
  const tags = dedupeWeeklyTags(input.tags, WEEKLY_ANNOTATION_TAG_MAX);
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
    lines.push(`「${prev.slice(0, WEEKLY_ANNOTATION_TEXT_MAX + 30)}」`);
  }
  return { system: P.system, user: lines.join('\n') };
}

export interface ValidWeeklyValue {
  keywords: string[];
  tension: string;
  question: string;
  text: string;
}

/** 校验结构化值：恰好 3 个不同关键词、拉扯一句、提问一句（问句）；关键词 + 拉扯 + 提问合计 ≤120 字 */
export function validateWeeklyValue(rawKeywords: unknown, rawTension: unknown, rawQuestion: unknown): ValidWeeklyValue | null {
  if (!Array.isArray(rawKeywords) || rawKeywords.length !== WEEKLY_ANNOTATION_KEYWORDS) return null;
  const keywords: string[] = [];
  for (const raw of rawKeywords) {
    const kw = cleanWeeklyKeyword(raw, WEEKLY_ANNOTATION_KEYWORD_MAX);
    if (kw === null || keywords.includes(kw)) return null;
    keywords.push(kw);
  }
  if (typeof rawTension !== 'string' || typeof rawQuestion !== 'string') return null;
  const tension = rawTension.trim().replace(/^拉扯\s*[：:]\s*/, '');
  if (tension.length < 4 || tension.length > WEEKLY_ANNOTATION_TENSION_MAX) return null;
  if (/[？?]$/.test(tension)) return null;
  if (!/[。！!；;.…]$/.test(tension)) return null;
  let question = rawQuestion.trim().replace(/^提问\s*[：:]\s*/, '');
  if (question.length === 0 || question.length > WEEKLY_ANNOTATION_QUESTION_MAX) return null;
  if (!looksLikeQuestion(question)) return null;
  if (!/[？?]$/.test(question)) question = `${question.replace(/[。.!！~～]+$/, '')}？`;
  const text = `${tension}${question}`;
  const totalLength = keywords.join('').length + text.length;
  if (text.length < WEEKLY_ANNOTATION_MIN_CHARS || totalLength > WEEKLY_ANNOTATION_TEXT_MAX) return null;
  return { keywords, tension, question, text };
}

/** 输出契约：沉默词 → 宽松提取 JSON 对象 → keywords / tension / question 校验；不通过判 invalid_output */
export function parseWeeklyAnnotationReply(raw: string, fallbackModel: string | null = null): WeeklyAnnotationParse {
  if (looksLikeWeeklySilence(raw)) return { status: 'silence' };
  const obj = parseLlmJsonObject(raw);
  if (!obj) return { status: 'error', code: 'invalid_output' };
  const valid = validateWeeklyValue(obj.keywords, obj.tension, obj.question);
  if (!valid) return { status: 'error', code: 'invalid_output' };
  return { status: 'ok', ...valid, model: normalizeModelName(fallbackModel) };
}

function buildWeeklyLine(
  entry: WeeklyAnnotationEntry,
  now = Date.now(),
): WeeklyAnnotationLine | null {
  const valid = validateWeeklyValue(entry.keywords, entry.tension, entry.question);
  if (!valid) return null;
  const model = normalizeModelName(entry.model);
  const at = typeof entry.at === 'number' && Number.isFinite(entry.at) ? entry.at : now;
  return { ...valid, ...(model ? { model } : {}), at };
}

/** 读取当前周快照的周记批注；键失配、结构不合法（含旧 v1 文本条目）或存储异常一律返回 null */
export function readWeeklyAnnotation(
  input: WeeklyAnnotationInput,
  storage: AnnotationStorage | null = defaultStorage(),
): WeeklyAnnotationLine | null {
  try {
    const raw = storage?.getItem(weeklyAnnotationCacheKey(input)) ?? null;
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const obj = parsed as Record<string, unknown>;
    const line = buildWeeklyLine({
      keywords: obj.keywords as readonly string[],
      tension: obj.tension as string,
      question: obj.question as string,
      model: obj.model as string | undefined,
      at: typeof obj.at === 'number' ? obj.at : 0,
    }, 0);
    return line;
  } catch {
    return null;
  }
}

/** 写入周记缓存：同一周只留最新快照；周记缓存独立最多 24 条按 at 淘汰最旧；失败仍返回本次结果 */
export function writeWeeklyAnnotation(
  input: WeeklyAnnotationInput,
  entry: WeeklyAnnotationEntry,
  storage: AnnotationStorage | null = defaultStorage(),
): WeeklyAnnotationLine | null {
  const line = buildWeeklyLine(entry);
  if (!line) return null;
  writeWeeklyCache(storage, {
    key: weeklyAnnotationCacheKey(input),
    prefix: WEEKLY_ANNOTATION_CACHE_PREFIX,
    ownPrefix: `${WEEKLY_ANNOTATION_CACHE_PREFIX}${input.weekKey}.`,
    max: WEEKLY_ANNOTATION_CACHE_MAX,
    value: line,
  });
  return line;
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