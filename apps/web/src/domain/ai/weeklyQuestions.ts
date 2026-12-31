/**
 * 周记里的问句（M173-06）：从本机周记批注（`note.annot.week.v2.*`）与本周一页（`note.weekly.page.v1.*`）缓存里取出每周最新的一问。
 * 只读本机缓存、不联网；是否调用由上层按大模型总开关决定（关闭时不读）。
 */
import { defaultAnnotationStorage, eachStorageKeys, type AnnotationStorage } from './annotationStore.ts';
import { WEEKLY_ANNOTATION_CACHE_PREFIX } from './weeklyAnnotation.ts';
import { WEEKLY_PAGE_CACHE_PREFIX } from './weeklyPage.ts';

/** 一周返一条，最多回多少周 */
export const WEEKLY_QUESTION_LIMIT = 12;

export interface WeeklyQuestionEntry {
  /** 周键占位的 noteId（`week:<weekKey>`）：周记没有原卡，回应时不带 @ 提及 */
  noteId: string;
  text: string;
  at: number;
}

function weekKeyFromKey(key: string, prefix: string): string {
  const rest = key.slice(prefix.length);
  const dot = rest.lastIndexOf('.');
  return dot > 0 ? rest.slice(0, dot) : rest;
}

function parseEntry(raw: string | null): { text: string; at: number } | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const o = parsed as Record<string, unknown>;
    const text = typeof o.question === 'string' ? o.question.trim() : '';
    if (!text) return null;
    if (typeof o.at !== 'number' || !Number.isFinite(o.at) || o.at < 0) return null;
    return { text, at: o.at };
  } catch {
    return null;
  }
}

/** 本周两份缓存同池：同一周取 at 最新的一条；坏条目跳过，结果按 at 倒序截断 */
export function readWeeklyQuestions(
  storage: AnnotationStorage | null = defaultAnnotationStorage(),
  limit = WEEKLY_QUESTION_LIMIT,
): WeeklyQuestionEntry[] {
  if (!storage) return [];
  const byWeek = new Map<string, { text: string; at: number }>();
  for (const prefix of [WEEKLY_ANNOTATION_CACHE_PREFIX, WEEKLY_PAGE_CACHE_PREFIX]) {
    for (const key of eachStorageKeys(storage, prefix)) {
      let raw: string | null = null;
      try {
        raw = storage.getItem(key);
      } catch {
        continue;
      }
      const entry = parseEntry(raw);
      if (!entry) continue;
      const weekKey = weekKeyFromKey(key, prefix);
      if (!weekKey) continue;
      const prev = byWeek.get(weekKey);
      if (!prev || entry.at > prev.at) byWeek.set(weekKey, entry);
    }
  }
  return [...byWeek.entries()]
    .map(([weekKey, entry]) => ({ noteId: `week:${weekKey}`, text: entry.text, at: entry.at }))
    .sort((a, b) => b.at - a.at)
    .slice(0, Math.max(0, limit));
}
