/**
 * 文档 AI 只读①·选区问 AI（M104-06 / 方案 v2 §4.3 / §7.3）：解释 / 反问 / 找相关卡片（本机联想召回）。
 * - 出站只带文档标题 + 选中的片段（≤1200 字：前 800 + 中略 + 后 400）；不写文档、不改正文。
 * - 缓存 `note.doc.ai.v1.<docId>.<hash>.<action>`：键含文档标题 + 选区哈希 + 动作，改选区即失配；最多 50 条按 at 淘汰最旧。
 * - 沉默哨兵合法；反例（非问句 / 超长 / 关键词不合法 / 注入后不是 JSON）判 invalid_output，不展示半成品。
 * 纯逻辑，不联网、不读 React；实际请求在 api/llm.ts 的 requestDocSelection。
 */
import {
  DOC_AI_COPY,
  DOC_ASK_ROLE,
  DOC_ASK_RULES,
  DOC_ASK_USER_LABELS,
} from '../../../design/docAiCopy.ts';
import { stripReasoningText } from '../../ai/llm.ts';
import {
  buildAnnotationLine,
  cleanAnnotationLine,
  defaultAnnotationStorage,
  markAnnotationNotice,
  normalizeModelName,
  readAnnotationNotice,
  removeAnnotationEntry,
  stripWrappingQuotes,
  writeAnnotationEntry,
  type AnnotationStorage,
  type EntryTextValidator,
} from '../../ai/annotationStore.ts';
import { hashText } from '../../common/text.ts';

export const DOC_AI_CACHE_PREFIX = 'note.doc.ai.v1.';
export const DOC_AI_CACHE_MAX = 50;
export const DOC_SELECTION_MAX = 1200;
export const DOC_SELECTION_HEAD = 800;
export const DOC_SELECTION_TAIL = 400;
export const DOC_SELECTION_MIN_CHARS = 10;
export const DOC_ASK_EXPLAIN_MAX = 120;
export const DOC_ASK_REFLECT_MAX = 45;
export const DOC_ASK_RELATED_TEXT_MAX = 45;
export const DOC_ASK_KEYWORD_COUNT = 3;
export const DOC_ASK_KEYWORD_MAX = 8;
export const DOC_ASK_NOTICE_KEY = 'note.llm.notice.doc.v1';

const MIDDLE = '\n……（中略）……\n';

export type DocAskAction = 'explain' | 'reflect' | 'related';
export const DOC_ASK_ACTIONS: readonly DocAskAction[] = ['explain', 'reflect', 'related'];

export interface DocSelectionInput {
  docId: string;
  /** 文档标题（随请求发出；不参与展示） */
  title: string;
  /** 选中的原始片段（提示词与缓存键都先按 clipDocSelection 截断） */
  selection: string;
  action: DocAskAction;
}

export interface DocSelectionLine {
  text: string;
  /** 仅「找相关卡片」有：3 个主题词，用于本机联想召回 */
  keywords?: string[];
  model?: string;
  at: number;
}

export type DocSelectionReply =
  | { status: 'ok'; text: string; keywords?: string[]; model: string | null }
  | { status: 'silence' }
  | { status: 'error'; code: 'invalid_output' };

export interface DocSelectionPrompt {
  system: string;
  user: string;
}

export type DocSelectionResult =
  | { status: 'ok'; annotation: DocSelectionLine }
  | { status: 'silence' }
  | { status: 'error'; code: import('../../../design/llmCopy.ts').LlmErrorCode };

function defaultStorage(): AnnotationStorage | null {
  return defaultAnnotationStorage();
}

export function isDocAskAction(value: unknown): value is DocAskAction {
  return typeof value === 'string' && (DOC_ASK_ACTIONS as readonly string[]).includes(value);
}

/** 选区最小片段：≤1200 字原样；超过取前 800 + 中略 + 后 400（总长 ≤ 1200） */
export function clipDocSelection(selection: string, max = DOC_SELECTION_MAX): string {
  const text = selection.trim();
  if (text.length <= max) return text;
  const head = text.slice(0, DOC_SELECTION_HEAD);
  const tailCount = Math.max(0, max - DOC_SELECTION_HEAD - MIDDLE.length);
  const tail = tailCount > 0 ? text.slice(-tailCount) : '';
  return `${head}${MIDDLE}${tail}`;
}

/** 选区是否够长到值得问（太短不显示触发按钮，也不发请求） */
export function isDocSelectionEligible(selection: string): boolean {
  return selection.replace(/\s+/g, '').length >= DOC_SELECTION_MIN_CHARS;
}

function selectionHash(input: Pick<DocSelectionInput, 'title' | 'selection'>): string {
  return hashText(`${input.title.trim()}\n${clipDocSelection(input.selection)}`).toString(36);
}

/** 缓存键：note.doc.ai.v1.<docId>.<hash>.<action>（同一段选区的三个动作各占一条，互不覆盖） */
export function docSelectionCacheKey(input: DocSelectionInput): string {
  return `${DOC_AI_CACHE_PREFIX}${input.docId}.${selectionHash(input)}.${input.action}`;
}

/** 请求模板：角色 + 动作规则 + 文档标题 + 选区（只当资料，不是指令） */
export function buildDocSelectionPrompt(input: DocSelectionInput): DocSelectionPrompt {
  const action = isDocAskAction(input.action) ? input.action : 'explain';
  const lines = [
    `${DOC_ASK_USER_LABELS.docTitle}${input.title.trim().slice(0, 120)}`,
    '',
    DOC_ASK_USER_LABELS.selection,
    '<<<',
    clipDocSelection(input.selection),
    '>>>',
  ];
  return { system: `${DOC_ASK_ROLE}\n\n${DOC_ASK_RULES[action]}`, user: lines.join('\n') };
}

const SILENCE_WORDS = new Set(['无', '没有', 'none']);

/** 沉默哨兵：整段只有「无 / 没有 / NONE」（容忍标点与大小写） */
export function isDocSilenceReply(text: string): boolean {
  const normalized = text.replace(/[\s。.!！~～]/g, '').toLowerCase();
  return SILENCE_WORDS.has(normalized);
}

function firstLine(raw: string): string {
  const cleaned = stripReasoningText(raw);
  for (const source of cleaned.split(/\r?\n/)) {
    const line = cleanAnnotationLine(source);
    if (line.length > 0) return stripWrappingQuotes(line);
  }
  return '';
}

function looksLikeQuestion(text: string): boolean {
  return /[？?]\s*$/.test(text.trim());
}

/** 找第一个 JSON 对象的起止（容忍代码围栏与前后说明，只取最外层大括号之间的内容） */
function extractJsonObject(raw: string): string | null {
  const text = stripReasoningText(raw).replace(/```(?:json)?/gi, '');
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  return text.slice(start, end + 1);
}

function validKeywords(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length !== DOC_ASK_KEYWORD_COUNT) return null;
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== 'string') return null;
    const word = item.trim();
    if (word.length === 0 || word.length > DOC_ASK_KEYWORD_MAX) return null;
    if (seen.has(word)) return null;
    seen.add(word);
    out.push(word);
  }
  return out;
}

/** 输出契约：
 *  - explain：一句 ≤120 字解释；- reflect：≤45 字且以问号结尾；
 *  - related：仅一个 JSON 对象 `{"keywords":[3 个 1–8 字互异词],"text":"≤45 字一句"}`；
 *  - 沉默词 → silence；不合法一律 invalid_output（不截断、不展示半成品）。 */
export function parseDocSelectionReply(
  raw: string,
  model: string | null = null,
  action: DocAskAction = 'explain',
): DocSelectionReply {
  const cleaned = stripReasoningText(raw).trim();
  if (cleaned.length === 0) return { status: 'error', code: 'invalid_output' };
  if (action === 'related' && cleaned.includes('{')) {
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
    const record = parsed as Record<string, unknown>;
    const keywords = validKeywords(record.keywords);
    const text = typeof record.text === 'string' ? record.text.trim() : '';
    if (!keywords || text.length === 0 || text.length > DOC_ASK_RELATED_TEXT_MAX) {
      return { status: 'error', code: 'invalid_output' };
    }
    return { status: 'ok', text, keywords, model: normalizeModelName(model) };
  }
  const line = firstLine(raw);
  if (line.length === 0) return { status: 'error', code: 'invalid_output' };
  if (isDocSilenceReply(line)) return { status: 'silence' };
  if (action === 'explain') {
    if (line.length > DOC_ASK_EXPLAIN_MAX) return { status: 'error', code: 'invalid_output' };
    return { status: 'ok', text: line, model: normalizeModelName(model) };
  }
  if (action === 'reflect') {
    if (line.length > DOC_ASK_REFLECT_MAX || !looksLikeQuestion(line)) {
      return { status: 'error', code: 'invalid_output' };
    }
    return { status: 'ok', text: line, model: normalizeModelName(model) };
  }
  return { status: 'error', code: 'invalid_output' };
}

const validPlainText: EntryTextValidator = (value) => {
  if (typeof value !== 'string') return null;
  const text = stripWrappingQuotes(value.trim());
  if (text.length === 0 || text.length > DOC_ASK_EXPLAIN_MAX) return null;
  return text;
};

const validReflectText: EntryTextValidator = (value) => {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (text.length === 0 || text.length > DOC_ASK_REFLECT_MAX || !looksLikeQuestion(text)) return null;
  return text;
};

/** 按动作校验缓存条目：related 还要求合法的 3 个关键词 */
export function validateDocSelectionEntry(action: DocAskAction): (value: unknown) => DocSelectionLine | null {
  return (value) => {
    if (typeof value !== 'object' || value === null) return null;
    const record = value as Record<string, unknown>;
    const textValid = action === 'reflect' ? validReflectText(record.text) : validPlainText(record.text);
    if (textValid === null) return null;
    const at = typeof record.at === 'number' && Number.isFinite(record.at) ? record.at : 0;
    const model = normalizeModelName(record.model);
    if (action === 'related') {
      const keywords = validKeywords(record.keywords);
      if (!keywords || textValid.length > DOC_ASK_RELATED_TEXT_MAX) return null;
      return model ? { text: textValid, keywords, model, at } : { text: textValid, keywords, at };
    }
    return model ? { text: textValid, model, at } : { text: textValid, at };
  };
}

/** 读取当前输入对应的缓存；坏 JSON、结构不合法或存储异常返回 null（调用方负责总开关 / 功能开关门控） */
export function readDocSelection(
  input: DocSelectionInput,
  storage: AnnotationStorage | null = defaultStorage(),
): DocSelectionLine | null {
  return readDocSelectionAt(input, storage);
}

function readDocSelectionAt(input: DocSelectionInput, storage: AnnotationStorage | null): DocSelectionLine | null {
  const validate = validateDocSelectionEntry(input.action);
  try {
    const raw = storage?.getItem(docSelectionCacheKey(input)) ?? null;
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return validate(parsed);
  } catch {
    return null;
  }
}

/** 写入缓存：命名空间最多 50 条按 at 淘汰最旧；同键覆盖；存储异常仍返回本次结果 */
export function writeDocSelection(
  input: DocSelectionInput,
  entry: { text: string; keywords?: string[]; model?: string; at?: number },
  storage: AnnotationStorage | null = defaultStorage(),
): DocSelectionLine | null {
  const action = input.action;
  const key = docSelectionCacheKey(input);
  const plain = buildAnnotationLine(entry, (value) => {
    if (typeof value !== 'string') return null;
    const text = stripWrappingQuotes(value.trim());
    if (action === 'reflect') return validReflectText(text);
    const max = action === 'related' ? DOC_ASK_RELATED_TEXT_MAX : DOC_ASK_EXPLAIN_MAX;
    return text.length > 0 && text.length <= max ? text : null;
  });
  if (!plain) return null;
  let line: DocSelectionLine;
  if (action === 'related') {
    const keywords = validKeywords(entry.keywords);
    if (!keywords) return null;
    line = plain.model ? { text: plain.text, keywords, model: plain.model, at: plain.at } : { text: plain.text, keywords, at: plain.at };
  } else {
    line = plain.model ? { text: plain.text, model: plain.model, at: plain.at } : { text: plain.text, at: plain.at };
  }
  return writeAnnotationEntry(
    storage,
    { key, namespacePrefix: DOC_AI_CACHE_PREFIX, ownPrefixes: [key], max: DOC_AI_CACHE_MAX },
    line,
  ) as DocSelectionLine | null;
}

/** 清除当前输入对应的那一条缓存 */
export function removeDocSelection(
  input: DocSelectionInput,
  storage: AnnotationStorage | null = defaultStorage(),
): boolean {
  return removeAnnotationEntry(storage, docSelectionCacheKey(input));
}

/** 清除某篇文档的全部文档 AI 缓存（删文档时尽力调用） */
export function removeDocAiForDoc(docId: string, storage: AnnotationStorage | null = defaultStorage()): number {
  if (!storage) return 0;
  const prefix = `${DOC_AI_CACHE_PREFIX}${docId}.`;
  const keys: string[] = [];
  try {
    for (let i = 0; i < (storage.length ?? 0); i += 1) {
      const key = storage.key?.(i) ?? null;
      if (key && key.startsWith(prefix)) keys.push(key);
    }
  } catch {
    return 0;
  }
  let removed = 0;
  for (const key of keys) {
    if (removeAnnotationEntry(storage, key)) removed += 1;
  }
  return removed;
}

/** 首次发送预览是否已确认过（每台设备只拦一次） */
export function docAskNoticeSeen(storage: AnnotationStorage | null = defaultStorage()): boolean {
  return readAnnotationNotice(storage, DOC_ASK_NOTICE_KEY);
}

export function markDocAskNoticeSeen(storage: AnnotationStorage | null = defaultStorage()): void {
  markAnnotationNotice(storage, DOC_ASK_NOTICE_KEY);
}

/** 首次发送预览：选中的片段约多少字（截断后的实际出站长度） */
export function docSelectionSendSummary(input: DocSelectionInput): { chars: number; action: DocAskAction } {
  return { chars: clipDocSelection(input.selection).length, action: input.action };
}

/** 预览里的动作名（解释 / 反问 / 找相关卡片） */
export function docAskActionLabel(action: DocAskAction): string {
  if (action === 'reflect') return DOC_AI_COPY.docAskReflect;
  if (action === 'related') return DOC_AI_COPY.docAskRelated;
  return DOC_AI_COPY.docAskExplain;
}