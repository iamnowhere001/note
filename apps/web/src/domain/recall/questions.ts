/** 问句台账（R8 / ADR-0046）：把卡里的问号、批注里的一问汇成本机「未回答的一问」；只存本机，不上报、不联网 */
import { hashText } from '../ai/annotationKeys.ts';
import { richToPlain } from '../rich/richText.ts';
import { defaultStorage } from '../common/storage.ts';

export const QUESTIONS_KEY = 'note.recall.questions';
export const QUESTION_LIMIT = 200;
export const QUESTION_MIN = 4;
export const QUESTION_MAX = 80;

export type QuestionSource = 'memo' | 'annotation' | 'weekly';

export interface RecallQuestion {
  id: string;
  noteId: string;
  text: string;
  source: QuestionSource;
  createdAt: number;
  answeredAt: number | null;
}

export interface QuestionStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const SOURCES: readonly QuestionSource[] = ['memo', 'annotation', 'weekly'];

/** 从一段纯文本取最后一句以问号收尾的话；太短、太长或不是问句返回 null */
export function extractQuestion(raw: string): string | null {
  const text = raw.replace(/\s+/g, ' ').trim();
  if (text.length === 0) return null;
  const last = text[text.length - 1];
  if (last !== '?' && last !== '？') return null;
  const parts = text
    .split(/(?<=[。！？!?\n])/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  const tail = parts.length > 0 ? (parts[parts.length - 1] as string) : text;
  if (tail.length < QUESTION_MIN || tail.length > QUESTION_MAX) return null;
  return tail;
}

/** @提及 标记：回应里引用的原卡标题（可能本身是问句）不算这张卡自己的问句 */
const MENTION_MARKUP_RE = /@\[[^[\]\\]*\]\((?:note|doc):[^()[\]\s]+\)/g;

/** 笔记正文里的问句（先去富文本标记与 @提及；标签行不算） */
export function memoQuestionOf(content: string): string | null {
  const plain = richToPlain(content.replace(MENTION_MARKUP_RE, ''))
    .replace(/(^|\s)#[^\s#]+/g, ' ')
    .trim();
  return extractQuestion(plain);
}

export function questionId(noteId: string, source: QuestionSource, text: string): string {
  return `${source}:${noteId}:${hashText(`${source}\n${text}`).toString(36)}`;
}

export function normalizeQuestion(raw: unknown): RecallQuestion | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const o = raw as Record<string, unknown>;
  const noteId = typeof o.noteId === 'string' ? o.noteId.trim() : '';
  const text = typeof o.text === 'string' ? o.text.trim().slice(0, 120) : '';
  const source = SOURCES.includes(o.source as QuestionSource) ? (o.source as QuestionSource) : null;
  if (!noteId || !text || !source) return null;
  const createdAt = typeof o.createdAt === 'number' && Number.isFinite(o.createdAt) ? o.createdAt : 0;
  const answeredAt = typeof o.answeredAt === 'number' && Number.isFinite(o.answeredAt) ? o.answeredAt : null;
  return { id: questionId(noteId, source, text), noteId, text, source, createdAt, answeredAt };
}

/** 读台账：结构不合法跳过，超过上限只留最新的那些（按 createdAt） */
export function readQuestions(storage: QuestionStorage | null = defaultStorage()): RecallQuestion[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(QUESTIONS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: RecallQuestion[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      const q = normalizeQuestion(item);
      if (!q || seen.has(q.id)) continue;
      seen.add(q.id);
      out.push(q);
    }
    return out.sort((a, b) => b.createdAt - a.createdAt).slice(0, QUESTION_LIMIT);
  } catch {
    return [];
  }
}

export function writeQuestions(
  list: readonly RecallQuestion[],
  storage: QuestionStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    const clean = [...list].sort((a, b) => b.createdAt - a.createdAt).slice(0, QUESTION_LIMIT);
    storage.setItem(QUESTIONS_KEY, JSON.stringify(clean));
  } catch {
    // 存储不可用时静默放弃
  }
}

export function clearQuestions(storage: QuestionStorage | null = defaultStorage()): void {
  try {
    storage?.removeItem(QUESTIONS_KEY);
  } catch {
    // 忽略
  }
}

/** 合并：同 id 保留已有（不重置 answeredAt），新问句追加；结果按时间倒序截断 */
export function mergeQuestions(
  existing: readonly RecallQuestion[],
  incoming: readonly RecallQuestion[],
): RecallQuestion[] {
  const byId = new Map<string, RecallQuestion>();
  for (const q of existing) byId.set(q.id, q);
  for (const q of incoming) if (!byId.has(q.id)) byId.set(q.id, q);
  return [...byId.values()].sort((a, b) => b.createdAt - a.createdAt).slice(0, QUESTION_LIMIT);
}

export interface MemoLike {
  id: string;
  content: string;
  createdAt: number;
  deletedAt?: number | null;
}

/** 从本机笔记抽出问句（删掉的卡不算） */
export function memoQuestions(notes: readonly MemoLike[]): RecallQuestion[] {
  const out: RecallQuestion[] = [];
  for (const note of notes) {
    if (note.deletedAt) continue;
    const text = memoQuestionOf(note.content);
    if (!text) continue;
    out.push({
      id: questionId(note.id, 'memo', text),
      noteId: note.id,
      text,
      source: 'memo',
      createdAt: note.createdAt,
      answeredAt: null,
    });
  }
  return out;
}

export interface AnnotationQuestionLike {
  noteId: string;
  text: string;
  at: number;
}

/** 从批注一问生成台账条目（source = annotation，属于模型来源） */
export function annotationQuestions(entries: readonly AnnotationQuestionLike[]): RecallQuestion[] {
  const out: RecallQuestion[] = [];
  for (const e of entries) {
    const text = extractQuestion(e.text);
    if (!text) continue;
    out.push({
      id: questionId(e.noteId, 'annotation', text),
      noteId: e.noteId,
      text,
      source: 'annotation',
      createdAt: e.at,
      answeredAt: null,
    });
  }
  return out;
}

export interface WeeklyQuestionLike {
  noteId: string;
  text: string;
  at: number;
}

/** 从周记的一问生成台账条目（source = weekly，属于模型来源；noteId 为周键占位） */
export function weeklyQuestions(entries: readonly WeeklyQuestionLike[]): RecallQuestion[] {
  const out: RecallQuestion[] = [];
  for (const e of entries) {
    const noteId = e.noteId.trim();
    const text = e.text.trim().slice(0, 120);
    if (!noteId || !text) continue;
    out.push({
      id: questionId(noteId, 'weekly', text),
      noteId,
      text,
      source: 'weekly',
      createdAt: e.at,
      answeredAt: null,
    });
  }
  return out;
}

/** 总开关关掉时，模型来源（批注 / 周记）的问句一律不显示，只看用户自己卡里的问号 */
export function visibleQuestions(list: readonly RecallQuestion[], llmEnabled: boolean): RecallQuestion[] {
  return llmEnabled ? [...list] : list.filter((q) => q.source === 'memo');
}

/** 这张卡上还没回应、最新的一条问句 */
export function unansweredForNote(list: readonly RecallQuestion[], noteId: string): RecallQuestion | null {
  const hit = list.find((q) => q.noteId === noteId && q.answeredAt === null);
  return hit ?? null;
}

/** 标记某条问句已被回应（写回台账，返回新列表） */
export function markQuestionAnswered(list: readonly RecallQuestion[], id: string, now: number): RecallQuestion[] {
  return list.map((q) => (q.id === id && q.answeredAt === null ? { ...q, answeredAt: now } : q));
}
