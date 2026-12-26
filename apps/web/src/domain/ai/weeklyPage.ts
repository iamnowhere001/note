/**
 * 本周一页（M104-10）：每周回顾里把这一周收成「关键词 + 三条要点 + 一个问题」的结构化一页。
 * - 独立提示词、独立输出契约（JSON 对象：keywords[1–3] / points[3] / question）与独立缓存命名空间 v1；
 * - 出站沿用周记批注上限：按时间最多 8 条笔记、每条前 160 字 + 常写标签，不发送整库或其它周；
 * - 缓存 `note.weekly.page.v1.<weekKey>.<hash>`，键覆盖该周全量笔记，编辑 / 删卡 / 换周即失配；
 * - 只展示、不自动写入；存为卡片必须经预览确认，走既有 note 创建通道（可同步、可撤销）。
 * 纯逻辑，不联网、不读 React；实际请求在 api/llm.ts 的 requestWeeklyPage。
 */
import { WEEKLY_PAGE_PROMPT } from '../../design/weeklyPageCopy.ts';
import { hashText } from '../common/text.ts';
import { stripReasoningText } from './llm.ts';
import {
  looksLikeQuestion,
  type AnnotationLine,
  type AnnotationPrompt,
  type AnnotationResultOf,
} from './annotation.ts';
import {
  cleanAnnotationLine,
  defaultAnnotationStorage,
  eachStorageKeys,
  markAnnotationNotice,
  normalizeModelName,
  readAnnotationNotice,
  removeAnnotationEntry,
  removeStorageKey,
  type AnnotationStorage,
} from './annotationStore.ts';
import { selectWeeklyCardSnippets, type WeeklyAnnotationCard } from './weeklyAnnotation.ts';

export const WEEKLY_PAGE_CACHE_PREFIX = 'note.weekly.page.v1.';
export const WEEKLY_PAGE_CACHE_MAX = 50;
export const WEEKLY_PAGE_MAX_CARDS = 8;
export const WEEKLY_PAGE_CARD_MAX = 160;
export const WEEKLY_PAGE_KEYWORDS_MAX = 3;
export const WEEKLY_PAGE_KEYWORD_MAX = 8;
export const WEEKLY_PAGE_POINTS = 3;
export const WEEKLY_PAGE_POINT_MAX = 40;
export const WEEKLY_PAGE_QUESTION_MAX = 45;
export const WEEKLY_PAGE_MIN_CHARS = 8;
export const WEEKLY_PAGE_MIN_CARDS = 2;
export const WEEKLY_PAGE_TAG_MAX = 5;
export const WEEKLY_PAGE_NOTICE_KEY = 'note.llm.notice.weekpage.v1';
export const WEEKLY_PAGE_CARD_TITLE = '本周一页';

export type WeeklyPageCard = WeeklyAnnotationCard;

export interface WeeklyPageInput {
  weekKey: string;
  rangeLabel: string;
  weekNoteCount: number;
  activeDays: number;
  tags: readonly string[];
  cards: readonly WeeklyPageCard[];
  /** 「换一条」时附带的上一条一页（仅用于本次请求，不参与缓存键） */
  previousPage?: string | null;
}

/** 结构化一页：text 为「要点 + 问题」拼合文本，兼容批注展示与「换一条」回传 */
export interface WeeklyPageLine extends AnnotationLine {
  keywords: string[];
  points: string[];
  question: string;
}

export interface WeeklyPageEntry {
  keywords: readonly string[];
  points: readonly string[];
  question: string;
  model?: string;
  at?: number;
}

export type WeeklyPagePrompt = AnnotationPrompt;
export type WeeklyPageResult = AnnotationResultOf<WeeklyPageLine>;

export type WeeklyPageParse =
  | { status: 'ok'; keywords: string[]; points: string[]; question: string; text: string; model: string | null }
  | { status: 'silence' }
  | { status: 'error'; code: 'invalid_output' };

function defaultStorage(): AnnotationStorage | null {
  return defaultAnnotationStorage();
}

function byTimeThenId(a: WeeklyPageCard, b: WeeklyPageCard): number {
  return a.createdAt - b.createdAt || a.id.localeCompare(b.id);
}

function sortedCards(cards: readonly WeeklyPageCard[]): WeeklyPageCard[] {
  return [...cards].sort(byTimeThenId);
}

function weeklyTags(tags: readonly string[]): string[] {
  const out: string[] = [];
  for (const tag of tags) {
    const name = tag.trim();
    if (name.length > 0 && !out.includes(name)) out.push(name);
    if (out.length >= WEEKLY_PAGE_TAG_MAX) break;
  }
  return out;
}

/** 资格：至少 2 条正文去空白 ≥8 字的笔记；空周 / 单卡周请用笔记自身批注 */
export function isWeeklyPageEligible(input: WeeklyPageInput): boolean {
  return input.cards.filter((c) => c.content.replace(/\s+/g, '').length >= WEEKLY_PAGE_MIN_CHARS).length >= WEEKLY_PAGE_MIN_CARDS;
}

/** 发送摘要（预览用）：总条数、实际取片段条数、标签数、单卡上限 */
export function weeklyPageSendSummary(input: WeeklyPageInput): {
  total: number;
  cards: number;
  tags: number;
  cardMax: number;
} {
  return {
    total: input.weekNoteCount,
    cards: selectWeeklyCardSnippets(input.cards).length,
    tags: weeklyTags(input.tags).length,
    cardMax: WEEKLY_PAGE_CARD_MAX,
  };
}

/** 缓存键：周键 + 该周全量笔记（id 与正文）哈希；编辑 / 删卡 / 换周自然失配 */
export function weeklyPageCacheKey(input: WeeklyPageInput): string {
  const body = sortedCards(input.cards)
    .map((c) => `${c.id}:${c.content}`)
    .join('\n');
  return `${WEEKLY_PAGE_CACHE_PREFIX}${input.weekKey}.${hashText(body).toString(36)}`;
}

/** 把结构化一页拼成「换一条」时回传的紧凑文本（也用于校样台复制） */
export function weeklyPagePlainText(value: { keywords: readonly string[]; points: readonly string[]; question: string }): string {
  const kw = value.keywords.length > 0 ? `关键词：${value.keywords.join(' / ')}；` : '';
  return `${kw}要点：${value.points.map((p, i) => `${i + 1}. ${p}`).join(' ')}；提问：${value.question}`;
}

/** 存为一张卡片时的正文（预览与最终写入同源）：标题带周区间，下面关键词 / 三条要点 / 一个问题 */
export function weeklyPageCardBody(
  value: { keywords: readonly string[]; points: readonly string[]; question: string },
  rangeLabel: string,
): string {
  const lines = [`${WEEKLY_PAGE_CARD_TITLE} · ${rangeLabel}`];
  if (value.keywords.length > 0) lines.push(`关键词：${value.keywords.join(' / ')}`);
  value.points.forEach((point, i) => lines.push(`${i + 1}. ${point}`));
  lines.push(`问：${value.question}`);
  return lines.join('\n');
}

/** 是否已存成「本周一页」卡片：再写本周一页时排除这些卡，避免把上周一页当作素材回喂，也避免存卡后快照键漂移 */
export function isWeeklyPageCard(content: string): boolean {
  return content.trimStart().startsWith(`${WEEKLY_PAGE_CARD_TITLE} · `);
}

/** 组装本周一页请求：只带本周摘要与有限笔记片段 + 可选上一条一页 */
export function buildWeeklyPagePrompt(input: WeeklyPageInput): WeeklyPagePrompt {
  const P = WEEKLY_PAGE_PROMPT;
  const snippets = selectWeeklyCardSnippets(input.cards);
  const tags = weeklyTags(input.tags);
  const lines: string[] = [
    `${P.weekLabel}（${input.rangeLabel}）：共 ${input.weekNoteCount} 条笔记，写了 ${input.activeDays} 天`,
  ];
  if (tags.length > 0) lines.push(`${P.tagLabel}：${tags.map((t) => `#${t}`).join('、')}`);
  lines.push('');
  lines.push(
    `${P.cardsLabel}（共 ${input.weekNoteCount} 条，按时间取 ${snippets.length} 条，每条只取前 ${WEEKLY_PAGE_CARD_MAX} 字）：`,
  );
  lines.push('<<<');
  for (const s of snippets) lines.push(`${s.label}：${s.text}`);
  lines.push('>>>');
  const prev = input.previousPage?.trim() ?? '';
  if (prev.length > 0) {
    lines.push('');
    lines.push(P.againLabel);
    lines.push(`「${prev.slice(0, 360)}」`);
  }
  return { system: P.system, user: lines.join('\n') };
}

function cleanKeyword(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const kw = value
    .replace(/^[#《「『（(]+/, '')
    .replace(/[《」』）)]+$/, '')
    .replace(/[，,。.；;？?！!、\s]+/g, '')
    .trim();
  if (kw.length === 0 || kw.length > WEEKLY_PAGE_KEYWORD_MAX) return null;
  return kw;
}

function cleanPoint(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const point = value
    .replace(/^\s*(?:[-*•]|\d+[.、)）])\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (point.length === 0 || point.length > WEEKLY_PAGE_POINT_MAX) return null;
  return point;
}

export interface ValidWeeklyPageValue {
  keywords: string[];
  points: string[];
  question: string;
  text: string;
}

/** 校验结构化一页：1–3 个不同关键词（各 ≤8 字）、恰好 3 条不重复要点（各 ≤40 字）、一个问句（≤45 字） */
export function validateWeeklyPageValue(rawKeywords: unknown, rawPoints: unknown, rawQuestion: unknown): ValidWeeklyPageValue | null {
  if (!Array.isArray(rawKeywords) || rawKeywords.length === 0 || rawKeywords.length > WEEKLY_PAGE_KEYWORDS_MAX) return null;
  const keywords: string[] = [];
  for (const raw of rawKeywords) {
    const kw = cleanKeyword(raw);
    if (kw === null || keywords.includes(kw)) return null;
    keywords.push(kw);
  }
  if (!Array.isArray(rawPoints) || rawPoints.length !== WEEKLY_PAGE_POINTS) return null;
  const points: string[] = [];
  for (const raw of rawPoints) {
    const point = cleanPoint(raw);
    if (point === null || points.includes(point)) return null;
    points.push(point);
  }
  if (typeof rawQuestion !== 'string') return null;
  let question = rawQuestion.trim().replace(/^(?:问|提问)\s*[：:]\s*/, '');
  if (question.length === 0 || question.length > WEEKLY_PAGE_QUESTION_MAX) return null;
  if (!looksLikeQuestion(question)) return null;
  if (!/[？?]$/.test(question)) question = `${question.replace(/[。.!！~～]+$/, '')}？`;
  const text = `${points.join('')}${question}`;
  return { keywords, points, question, text };
}

function extractJsonObject(raw: string): unknown {
  const cleaned = stripReasoningText(raw).trim();
  const fenced = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/```$/i, '').trim();
  const start = fenced.indexOf('{');
  const end = fenced.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(fenced.slice(start, end + 1));
  } catch {
    return null;
  }
}

function looksLikeSilenceRaw(raw: string): boolean {
  const cleaned = stripReasoningText(raw)
    .split(/\r?\n/)
    .map((line) => cleanAnnotationLine(line, true))
    .find((line) => line.length > 0);
  if (!cleaned) return false;
  const normalized = cleaned.replace(/[\s。.!！~～]/g, '').toLowerCase();
  return normalized === '无' || normalized === '没有' || normalized === 'none';
}

/** 输出契约：沉默词 → 宽松提取 JSON 对象 → keywords / points / question 校验；不通过判 invalid_output */
export function parseWeeklyPageReply(raw: string, fallbackModel: string | null = null): WeeklyPageParse {
  if (looksLikeSilenceRaw(raw)) return { status: 'silence' };
  const parsed = extractJsonObject(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { status: 'error', code: 'invalid_output' };
  const obj = parsed as Record<string, unknown>;
  const valid = validateWeeklyPageValue(obj.keywords, obj.points, obj.question);
  if (!valid) return { status: 'error', code: 'invalid_output' };
  return { status: 'ok', ...valid, model: normalizeModelName(fallbackModel) };
}

function buildWeeklyPageLine(entry: WeeklyPageEntry, now = Date.now()): WeeklyPageLine | null {
  const valid = validateWeeklyPageValue(entry.keywords, entry.points, entry.question);
  if (!valid) return null;
  const model = normalizeModelName(entry.model);
  const at = typeof entry.at === 'number' && Number.isFinite(entry.at) ? entry.at : now;
  return { ...valid, ...(model ? { model } : {}), at };
}

/** 读取当前周快照的本周一页；键失配、结构不合法或存储异常一律返回 null */
export function readWeeklyPage(
  input: WeeklyPageInput,
  storage: AnnotationStorage | null = defaultStorage(),
): WeeklyPageLine | null {
  try {
    const raw = storage?.getItem(weeklyPageCacheKey(input)) ?? null;
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const obj = parsed as Record<string, unknown>;
    return buildWeeklyPageLine(
      {
        keywords: obj.keywords as readonly string[],
        points: obj.points as readonly string[],
        question: obj.question as string,
        model: obj.model as string | undefined,
        at: typeof obj.at === 'number' ? obj.at : 0,
      },
      0,
    );
  } catch {
    return null;
  }
}

/** 写入本周一页缓存：同一周只留最新快照；命名空间最多 50 条按 at 淘汰最旧；失败仍返回本次结果 */
export function writeWeeklyPage(
  input: WeeklyPageInput,
  entry: WeeklyPageEntry,
  storage: AnnotationStorage | null = defaultStorage(),
): WeeklyPageLine | null {
  const line = buildWeeklyPageLine(entry);
  if (!line) return null;
  const key = weeklyPageCacheKey(input);
  if (!storage || typeof storage.setItem !== 'function') return line;
  const ownPrefix = `${WEEKLY_PAGE_CACHE_PREFIX}${input.weekKey}.`;
  const existing = eachStorageKeys(storage, WEEKLY_PAGE_CACHE_PREFIX);
  for (const other of existing) {
    if (other !== key && other.startsWith(ownPrefix)) removeStorageKey(storage, other);
  }
  const others = existing.filter((k) => k !== key && !k.startsWith(ownPrefix));
  if (others.length >= WEEKLY_PAGE_CACHE_MAX) {
    const sorted = others
      .map((k) => ({ key: k, at: entryAt(storage, k) }))
      .sort((a, b) => a.at - b.at);
    const overflow = sorted.length - (WEEKLY_PAGE_CACHE_MAX - 1);
    for (let i = 0; i < overflow; i += 1) removeStorageKey(storage, sorted[i]!.key);
  }
  try {
    storage.setItem(key, JSON.stringify(line));
  } catch {
    // 写入失败不影响本次展示
  }
  return line;
}

function entryAt(storage: AnnotationStorage, key: string): number {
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

/** 清除当前周快照的那一条本周一页 */
export function removeWeeklyPage(
  input: WeeklyPageInput,
  storage: AnnotationStorage | null = defaultStorage(),
): boolean {
  return removeAnnotationEntry(storage, weeklyPageCacheKey(input));
}

/** 本周一页首次发送预览是否已确认（独立一档，每台设备一次） */
export function weeklyPageNoticeSeen(storage: AnnotationStorage | null = defaultStorage()): boolean {
  return readAnnotationNotice(storage, WEEKLY_PAGE_NOTICE_KEY);
}

export function markWeeklyPageNoticeSeen(storage: AnnotationStorage | null = defaultStorage()): void {
  markAnnotationNotice(storage, WEEKLY_PAGE_NOTICE_KEY);
}