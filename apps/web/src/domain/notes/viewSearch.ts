/** 本地搜索（暴力回退路径）与查询解析（M101-04 自 view.ts 拆出；纯函数、无 DOM 依赖）。 */
import { matchesPostFilter, normalizeText, parseSearchQuery, type SearchFilters } from '@note/core';
import { activeNotes, startOfLocalDay, type NoteView } from './viewBase.ts';
import { filterByTag } from './viewTags.ts';

export function parseQuery(query: string): SearchFilters {
  return parseSearchQuery(query);
}

export interface SearchHit<T extends NoteView> {
  note: T;
  /** 相关度：命中词次数（越高越靠前），仅用于同一天内的稳定排序 */
  score: number;
}

/** 只按查询的筛选条件（标签 / 有图 / 置顶 / 时间）过滤未删除笔记；关键词匹配留给调用方 */
export function filterSearchConstraints<T extends NoteView>(notes: readonly T[], f: SearchFilters): T[] {
  let pool = activeNotes([...notes]);
  if (f.tag) pool = filterByTag(pool, f.tag);
  if (f.hasImage) pool = pool.filter((n) => n.attachmentIds.length > 0);
  if (f.pinnedOnly) pool = pool.filter((n) => n.pinned);
  if (f.after !== null) {
    const after = f.after;
    pool = pool.filter((n) => startOfLocalDay(n.createdAt) >= after);
  }
  if (f.before !== null) {
    // f.before 是本地零点，上界取「次日零点」而不是 +24h，避免夏令时切换日边界偏移
    const nextDay = new Date(f.before);
    nextDay.setDate(nextDay.getDate() + 1);
    const before = nextDay.getTime();
    pool = pool.filter((n) => startOfLocalDay(n.createdAt) < before);
  }
  return pool;
}

export function searchNotes<T extends NoteView>(notes: T[], query: string): SearchHit<T>[] {
  const f = parseQuery(query);
  if (
    f.terms.length === 0 &&
    f.tag === null &&
    !f.hasImage &&
    !f.pinnedOnly &&
    f.after === null &&
    f.before === null
  ) {
    return [];
  }
  const pool = filterSearchConstraints(notes, f);
  const normalizedTerms = f.terms.map(normalizeText);
  const regexes = f.terms.map((t) => new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu'));
  const hits: SearchHit<T>[] = [];
  for (const note of pool) {
    if (!matchesPostFilter(normalizeText(note.content), normalizedTerms)) continue;
    let score = 0;
    for (const re of regexes) score += note.content.match(re)?.length ?? 0;
    hits.push({ note, score });
  }
  return hits.sort(
    (a, b) => b.score - a.score || b.note.createdAt - a.note.createdAt || (a.note.id < b.note.id ? -1 : 1),
  );
}