/** 思维工具目录检索（ADR-0056：只检索目录元数据——标题 / 副题 / 摘要 / 关键词 / 板块名，不含正文全文）。
 *  纯函数，不碰 DOM 与网络；首页搜索框与单测共用。 */
import type { ToolRef, ToolsCatalog } from './types.ts';
import { orderedRefs } from './tools.ts';

export interface ToolSearchHit {
  ref: ToolRef;
  /** 本次查询词（原样保留大小写、去重），用于结果高亮 */
  terms: readonly string[];
  score: number;
}

/** 按空白（含全角空格）切词并去重；空串/纯空白返回空数组 */
export function parseSearchTerms(raw: string): string[] {
  const seen = new Set<string>();
  const terms: string[] = [];
  for (const part of raw.trim().split(/[\s\u3000]+/)) {
    if (part.length === 0) continue;
    const key = part.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    terms.push(part);
  }
  return terms;
}

function termScore(term: string, ref: ToolRef): number {
  const lead = ref.lead.toLowerCase();
  const title = ref.title.toLowerCase();
  const sub = ref.sub.toLowerCase();
  const keywords = ref.keywords.map((keyword) => keyword.toLowerCase());
  let score = 0;
  if (lead === term) score += 60;
  else if (lead.includes(term)) score += 40;
  else if (title.includes(term)) score += 30;
  if (keywords.some((keyword) => keyword === term)) score += 24;
  else if (keywords.some((keyword) => keyword.includes(term))) score += 14;
  if (sub.includes(term)) score += 8;
  if (ref.abstract.toLowerCase().includes(term)) score += 6;
  const section = `${ref.sectionOrdinal} ${ref.sectionName}`.toLowerCase();
  if (section.includes(term)) score += 2;
  return score;
}

/** 目录检索：多词为 AND；相关度从高到低，同分保持阅读顺序（含卷首/尾声）。空查询返回 [] */
export function searchTools(catalog: ToolsCatalog, raw: string): ToolSearchHit[] {
  const terms = parseSearchTerms(raw);
  if (terms.length === 0) return [];
  const hits: Array<ToolSearchHit & { order: number }> = [];
  orderedRefs(catalog).forEach((ref, order) => {
    let score = 0;
    for (const term of terms) {
      const hit = termScore(term.toLowerCase(), ref);
      if (hit === 0) return;
      score += hit;
    }
    hits.push({ ref, terms, score, order });
  });
  hits.sort((a, b) => b.score - a.score || a.order - b.order);
  return hits.map(({ ref, terms: matched, score }) => ({ ref, terms: matched, score }));
}