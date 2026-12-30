/** 每日回顾舞台的纯视图计算（M14-01）：笔记年龄、整批汇总与空态等待提示，全部无 DOM 依赖可单测 */
import { splitCardTags } from '../notes/view.ts';
import { visibleQuestions, type RecallQuestion } from '../recall/questions.ts';
import { mentionLabel } from '../rich/mention.ts';
import { mentionMarkup, richVisibleLength } from '../rich/richText.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

/** 笔记年龄（整天，向下取整；未来时间或异常时钟按 0 处理） */
export function reviewAgeDays(createdAt: number, now: number): number {
  return Math.max(0, Math.floor((now - createdAt) / DAY_MS));
}

export interface ReviewSummaryTag {
  key: string;
  name: string;
  count: number;
}

export interface ReviewSummary {
  count: number;
  /** 正文字数（富文本标记不计） */
  chars: number;
  /** 最早一张写于多少天前；空列表为 0 */
  oldestDays: number;
  /** 这一批出现的标签（每张笔记去重；按出现次数倒序、名称升序） */
  tags: ReviewSummaryTag[];
}

export function summarizeReview(
  notes: ReadonlyArray<{ content: string; createdAt: number }>,
  now: number,
): ReviewSummary {
  let chars = 0;
  let oldest: number | null = null;
  const tagMap = new Map<string, ReviewSummaryTag>();
  for (const note of notes) {
    chars += richVisibleLength(note.content);
    if (oldest === null || note.createdAt < oldest) oldest = note.createdAt;
    for (const tag of splitCardTags(note.content).tags) {
      const cur = tagMap.get(tag.key);
      if (cur) cur.count += 1;
      else tagMap.set(tag.key, { key: tag.key, name: tag.name, count: 1 });
    }
  }
  const tags = [...tagMap.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'));
  return {
    count: notes.length,
    chars,
    oldestDays: oldest === null ? 0 : reviewAgeDays(oldest, now),
    tags,
  };
}

/** 把「写一句回应」拼成新笔记正文：回应 + 空行 + 原卡 @提及（ADR-0039）；空白回应返回空串 */
export function buildReviewReply(note: { id: string; content: string }, reply: string): string {
  const text = reply.trim();
  if (text.length === 0) return '';
  const label = mentionLabel(note.content) || '…';
  return `${text}\n\n${mentionMarkup(note.id, label)}`;
}

/** 完成页「重遇」：这批里之前（严格早于今天）已经看过几次的卡片数；今天刚看的卡不算 */
export function countReencounters(
  ids: readonly string[],
  reviewedDates: Record<string, readonly string[]>,
  today: string,
): number {
  let n = 0;
  for (const id of ids) {
    const dates = reviewedDates[id];
    if (dates && dates.some((d) => d < today)) n += 1;
  }
  return n;
}

/** 完成页「问题」：这批里仍未回应的问句条数；总开关关掉时模型来源（批注 / 周记）不算 */
export function countBatchQuestions(
  ids: readonly string[],
  questions: readonly RecallQuestion[],
  llmEnabled: boolean,
): number {
  const batch = new Set(ids);
  let n = 0;
  for (const q of visibleQuestions(questions, llmEnabled)) {
    if (q.answeredAt === null && batch.has(q.noteId)) n += 1;
  }
  return n;
}

export interface ReviewEmptyInfo {
  /** 范围内（尚未按年龄过滤）的笔记数 */
  total: number;
  /** 还要等几天，最早的一张才会进入候选；范围里没有笔记（或已满足）时为 null */
  waitDays: number | null;
}

/** 回顾空态引导：范围内有笔记但都太新时，告诉用户最早的一张还要等几天 */
export function reviewEmptyInfo(
  notes: ReadonlyArray<{ createdAt: number }>,
  minAgeDays: number,
  now: number,
): ReviewEmptyInfo {
  if (notes.length === 0) return { total: 0, waitDays: null };
  let oldest = notes[0]!.createdAt;
  for (const note of notes) if (note.createdAt < oldest) oldest = note.createdAt;
  const remainingMs = minAgeDays * DAY_MS - Math.max(0, now - oldest);
  return { total: notes.length, waitDays: remainingMs > 0 ? Math.max(1, Math.ceil(remainingMs / DAY_MS)) : null };
}
