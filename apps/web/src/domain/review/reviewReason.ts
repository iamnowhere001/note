/** 回顾来由（M173-04 / 提案 D）：解释「为什么是这张卡」，纯本机确定性、取其一、不参与选卡；无 DOM 依赖可单测 */
import { splitCardTags } from '../notes/view.ts';
import { weekStart } from '../recall/recallReport.ts';

/** 上次回顾它满这么多天才说「N 天没见」，避免把刚看过不久的卡解释成久别 */
export const REVIEW_ABSENCE_MIN_DAYS = 7;

export interface ReasonNote {
  id: string;
  content: string;
  createdAt: number;
}

export interface TagRank {
  key: string;
  name: string;
  count: number;
}

export type ReviewReason =
  { kind: 'question'; text: string } | { kind: 'absence'; days: number } | { kind: 'weeklyTag'; tag: string };

export interface ReviewReasonInput {
  note: ReasonNote;
  /** 本地今天 YYYY-MM-DD */
  today: string;
  /** 这张卡的已回顾本地日期（note.review.seen 的记录）；未看过可省略。只认严格早于今天的最近一天 */
  reviewedDates?: readonly string[];
  /** 这张卡仍未回应的旧问句原文；没有为 null */
  openQuestion: string | null;
  /** weeklyTagRanking 的结果（本周出现过的标签，已按次数倒序 + 名称升序） */
  weekTags: readonly TagRank[];
}

/** YYYY-MM-DD → 自 1970-01-01 起的日历日序号（按 UTC 建表，避免夏令时跨日）；非法返回 null */
function dayNumber(date: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isFinite(t) ? Math.floor(t / 86_400_000) : null;
}

/** 本周（本地周一 00:00 至今）写下的其它笔记里出现过的标签：每条笔记内去重，按次数倒序、同次数按名称升序 */
export function weeklyTagRanking(notes: readonly ReasonNote[], now: number, excludeId?: string | null): TagRank[] {
  const since = weekStart(now);
  const counts = new Map<string, TagRank>();
  for (const note of notes) {
    if (excludeId && note.id === excludeId) continue;
    if (note.createdAt < since) continue;
    const seen = new Set<string>();
    for (const tag of splitCardTags(note.content).tags) {
      if (seen.has(tag.key)) continue;
      seen.add(tag.key);
      const cur = counts.get(tag.key);
      if (cur) cur.count += 1;
      else counts.set(tag.key, { key: tag.key, name: tag.name, count: 1 });
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'));
}

/** 回顾来由：未回应的一问 > 上次看过满 7 天 > 与本周同标签；都不满足返回 null，不硬凑 */
export function reviewReasonFor(input: ReviewReasonInput): ReviewReason | null {
  if (input.openQuestion) return { kind: 'question', text: input.openQuestion };
  const today = dayNumber(input.today);
  if (today !== null && input.reviewedDates && input.reviewedDates.length > 0) {
    let last: number | null = null;
    for (const date of input.reviewedDates) {
      const n = dayNumber(date);
      if (n === null || n >= today) continue;
      if (last === null || n > last) last = n;
    }
    if (last !== null && today - last >= REVIEW_ABSENCE_MIN_DAYS) return { kind: 'absence', days: today - last };
  }
  if (input.weekTags.length > 0) {
    const mine = new Set(splitCardTags(input.note.content).tags.map((t) => t.key));
    for (const rank of input.weekTags) {
      if (mine.has(rank.key)) return { kind: 'weeklyTag', tag: rank.name };
    }
  }
  return null;
}
