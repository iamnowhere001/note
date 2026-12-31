/**
 * 搜索零结果 / 空态时的恢复选项（纯函数）：只描述「能怎么找回来」，不发起检索也不改查询本身。
 * - relaxQuery：查询里带筛选条件（#标签 / has:image / is:pinned / after / before）且还留着关键词时，
 *   去掉筛选后只搜关键词的查询串；没有可保留的关键词时为 null（清空才是出路）。
 * - writeText：可直接写进输入台的纯文字（去掉 has:/is:/after:/before: 语法片段，保留关键词与 #标签）；
 *   查询只剩筛选条件时为 null。
 * - 第二条路（M173-03 / 提案 E）：按当前标签 / 有图 / 置顶 / 时间约束确定性抽一张旧笺；标签 / 主题 chips。
 */
import { deskHash } from '../home/deskNote.ts';
import { filterSearchConstraints, parseQuery, type NoteView } from '../notes/view.ts';
import type { TagCandidate } from '../tags/tagCompletion.ts';
import type { SavedSearch } from './savedSearches.ts';

export interface SearchRecovery {
  relaxQuery: string | null;
  writeText: string | null;
}

/** 仅匹配会被 parseQuery 当作筛选的 token；无效日期等写法由 parseQuery 忽略，这里也不当成关键词 */
const FILTER_TOKEN = /^(?:has:image|is:pinned|(?:after|before):.+)$/u;

export function searchRecovery(query: string): SearchRecovery {
  const f = parseQuery(query);
  const hasFilter = f.tag !== null || f.hasImage || f.pinnedOnly || f.after !== null || f.before !== null;
  const relaxed = f.terms.join(' ');
  const kept = query
    .trim()
    .split(/\s+/u)
    .filter((t) => t.length > 0 && !FILTER_TOKEN.test(t));
  return {
    relaxQuery: hasFilter && relaxed.length > 0 ? relaxed : null,
    writeText: kept.length > 0 ? kept.join(' ') : null,
  };
}

/** 零结果时按当前查询的筛选约束（标签 / 有图 / 置顶 / 时间）得到可翻的旧笺池；关键词本身不参与（否则零结果池恒空） */
export function searchOldNotePool<T extends NoteView>(notes: readonly T[], query: string): T[] {
  return filterSearchConstraints(notes, parseQuery(query));
}

/** 按「查询 + 笔记 id」哈希排定顺序，再按盐值循环取一张（同查询同盐值必得同一张；池空返回 null） */
export function pickSearchOldNote<T extends NoteView>(pool: readonly T[], query: string, salt: number): T | null {
  if (pool.length === 0) return null;
  const ranked = pool
    .map((note) => ({ note, h: deskHash(`${query}|${note.id}`) }))
    .sort((a, b) => a.h - b.h || a.note.id.localeCompare(b.note.id));
  const n = Math.trunc(salt);
  const index = ((n % ranked.length) + ranked.length) % ranked.length;
  return ranked[index]?.note ?? null;
}

/** 从标签里找：按笔记数倒序取前 N 个（同数按名称），忽略计数为 0 的标签 */
export function searchFallbackTags(tags: readonly TagCandidate[], limit = 6): TagCandidate[] {
  return [...tags]
    .filter((t) => t.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'))
    .slice(0, Math.max(0, limit));
}

/** 从主题里找：沿用保存顺序取前 N 个 */
export function searchFallbackTopics(topics: readonly SavedSearch[], limit = 4): SavedSearch[] {
  return topics.slice(0, Math.max(0, limit));
}
