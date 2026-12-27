/**
 * 搜索零结果时的恢复选项（纯函数）：只描述「能怎么减」，不发起检索也不改查询本身。
 * - relaxQuery：查询里带筛选条件（#标签 / has:image / is:pinned / after / before）且还留着关键词时，
 *   去掉筛选后只搜关键词的查询串；没有可保留的关键词时为 null（清空才是出路）。
 * - writeText：可直接写进输入台的纯文字（去掉 has:/is:/after:/before: 语法片段，保留关键词与 #标签）；
 *   查询只剩筛选条件时为 null。
 */
import { parseQuery } from '../notes/view.ts';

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
