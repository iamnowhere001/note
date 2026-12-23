/** 本地搜索：FTS5（notes_fts）召回 + 精确后过滤；结果必须与暴力子串匹配一致。 */
import {
  matchesPostFilter,
  normalizeText,
  parseSearchQuery,
  parseTags,
  planQuery,
  tagNameKey,
  type SearchFilters,
} from '@note/core';
import type { LocalNote } from '@note/sync';
import { NOTE_COLUMNS, notesFromRows } from './notes-repo.ts';
import type { SqlExecutor } from './types.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface SearchHit {
  note: LocalNote;
  score: number;
}

function startOfLocalDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function activeNotes(exec: SqlExecutor): LocalNote[] {
  return notesFromRows(exec, `SELECT ${NOTE_COLUMNS} FROM notes WHERE deleted_at IS NULL ORDER BY created_at DESC, id ASC`);
}

function ftsCandidates(exec: SqlExecutor, match: string): LocalNote[] {
  return notesFromRows(
    exec,
    `SELECT ${NOTE_COLUMNS.split(', ')
      .map((c) => `n.${c}`)
      .join(', ')}
     FROM notes_fts JOIN notes n ON n.rowid = notes_fts.rowid
     WHERE notes_fts MATCH ? AND n.deleted_at IS NULL`,
    [match],
  );
}

// 按正文缓存解析/规整结果：搜索反复对同一批候选做标签与 normalizeText，上万张卡片时避免每轮重算与整表清空抖动
const SEARCH_CACHE_LIMIT = 50_000;
const tagCache = new Map<string, ReturnType<typeof parseTags>>();
const normalizedCache = new Map<string, string>();

function memoPut<V>(map: Map<string, V>, key: string, value: V): V {
  if (map.size >= SEARCH_CACHE_LIMIT) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, value);
  return value;
}

function cachedTags(content: string): ReturnType<typeof parseTags> {
  const hit = tagCache.get(content);
  if (hit) return hit;
  return memoPut(tagCache, content, parseTags(content));
}

function cachedNormalized(content: string): string {
  const hit = normalizedCache.get(content);
  if (hit !== undefined) return hit;
  return memoPut(normalizedCache, content, normalizeText(content));
}

interface TagFilter {
  prefix: boolean;
  key: string;
}

/** 标签查询解析一次供全部候选复用（避免每张卡片重复 NFKC/小写归一） */
function compileTagFilter(tagQuery: string): TagFilter {
  const raw = tagNameKey(tagQuery.replace(/^#/, ''));
  const prefix = raw.endsWith('/*');
  return { prefix, key: prefix ? raw.slice(0, -2) : raw };
}

function hasTag(content: string, filter: TagFilter): boolean {
  return cachedTags(content).some((t) =>
    filter.prefix ? t.key === filter.key || t.key.startsWith(`${filter.key}/`) : t.key === filter.key,
  );
}

function matchesFilters(note: LocalNote, f: SearchFilters, tagFilter: TagFilter | null): boolean {
  if (tagFilter !== null && !hasTag(note.content, tagFilter)) return false;
  if (f.hasImage && note.attachmentIds.length === 0) return false;
  if (f.pinnedOnly && !note.pinned) return false;
  if (f.after !== null && startOfLocalDay(note.createdAt) < f.after) return false;
  if (f.before !== null && startOfLocalDay(note.createdAt) >= f.before + DAY_MS) return false;
  return true;
}

const ESCAPE_RE = /[.*+?^${}()|[\]\\]/g;

function scoreOf(content: string, regexes: RegExp[]): number {
  let score = 0;
  for (const re of regexes) score += content.match(re)?.length ?? 0;
  return score;
}

/** 在本地库执行搜索（只返回未删除卡片） */
export function searchNotesInDb(exec: SqlExecutor, query: string): SearchHit[] {
  const f = parseSearchQuery(query);
  if (f.terms.length === 0 && f.tag === null && !f.hasImage && !f.pinnedOnly && f.after === null && f.before === null) {
    return [];
  }
  const plan = planQuery(f.terms.join(' '));
  // f.terms 为空时 plan.fts 必为 null，直接走一次全表未删除卡片，不再重复查询
  const pool = plan.fts !== null ? ftsCandidates(exec, plan.fts) : activeNotes(exec);
  const regexes = f.terms.map((t) => new RegExp(t.replace(ESCAPE_RE, '\\$&'), 'giu'));
  const tagFilter = f.tag !== null ? compileTagFilter(f.tag) : null;

  const hits: SearchHit[] = [];
  for (const note of pool) {
    if (!matchesFilters(note, f, tagFilter)) continue;
    if (f.terms.length > 0 && !matchesPostFilter(cachedNormalized(note.content), plan.terms)) continue;
    hits.push({ note, score: scoreOf(note.content, regexes) });
  }
  return hits.sort(
    (a, b) => b.score - a.score || b.note.createdAt - a.note.createdAt || (a.note.id < b.note.id ? -1 : 1),
  );
}
