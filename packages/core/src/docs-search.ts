/** 文档搜索：索引文本构建（M66-03）+ 查询解析 / 暴力匹配（ADR-0050 §搜索，与卡片同一 CJK bigram + 精确后过滤策略）。 */
import { buildSearchText, matchesPostFilter, normalizeText, parseSearchQuery } from './search.ts';

const MD_LINK = /!?\[([^\]]*)\]\([^)]*\)/g;
const MD_FENCE = /^```[^\n]*$/gm;
const MD_LINE_PREFIX = /^[ \t]*[>#*+-]+\s+/gm;
const MD_SYMBOLS = /[*_~`#>|]/g;
const HTML_TAG = /<[^>\n]{1,120}>/g;

export function stripMarkdownForSearch(content: string): string {
  return content
    .replace(MD_FENCE, ' ')
    .replace(MD_LINK, '$1')
    .replace(HTML_TAG, ' ')
    .replace(MD_LINE_PREFIX, '')
    .replace(MD_SYMBOLS, ' ');
}

export function buildDocSearchText(title: string, content: string): string {
  return buildSearchText(`${title}\n${stripMarkdownForSearch(content)}`);
}

export interface SearchableDoc {
  id: string;
  title: string;
  content: string;
  updatedAt: number;
  deletedAt: number | null;
}

export interface SearchableKb {
  id: string;
  deletedAt: number | null;
}

/**
 * 文档搜索查询：返回归一化后的自由词；空查询或带 `#标签` / `has:image` / `is:pinned` /
 * `after:` / `before:` 等卡片筛选语法时返回 null（搜索浮层隐藏文档分组）。
 */
export function parseDocSearchQuery(query: string): string[] | null {
  const f = parseSearchQuery(query);
  if (f.tag !== null || f.hasImage || f.pinnedOnly || f.after !== null || f.before !== null) return null;
  if (f.terms.length === 0) return null;
  return f.terms.map(normalizeText);
}

export function docSearchFields(doc: Pick<SearchableDoc, 'title' | 'content'>): string {
  return normalizeText(`${doc.title}\n${stripMarkdownForSearch(doc.content)}`);
}

export function scoreDocFields(fields: string, terms: string[]): number {
  let score = 0;
  for (const term of terms) {
    let from = 0;
    while (from <= fields.length - term.length) {
      const at = fields.indexOf(term, from);
      if (at === -1) break;
      score += 1;
      from = at + 1;
    }
  }
  return score;
}

/** 内存暴力搜索（localStorage 回退 / 桌面端兜底）：未删文档 + 所属知识库未删，与 FTS 路径后过滤规则一致。 */
export function searchDocsInMemory<T extends SearchableDoc & { kbId: string }>(
  docs: T[],
  kbs: SearchableKb[],
  query: string,
): Array<{ doc: T; score: number }> {
  const terms = parseDocSearchQuery(query);
  if (terms === null) return [];
  const activeKbs = new Set<string>();
  for (const kb of kbs) if (kb.deletedAt === null) activeKbs.add(kb.id);
  const hits: Array<{ doc: T; score: number }> = [];
  for (const doc of docs) {
    if (doc.deletedAt !== null || !activeKbs.has(doc.kbId)) continue;
    const fields = docSearchFields(doc);
    if (!matchesPostFilter(fields, terms)) continue;
    hits.push({ doc, score: scoreDocFields(fields, terms) });
  }
  return hits.sort((a, b) => b.score - a.score || b.doc.updatedAt - a.doc.updatedAt || (a.doc.id < b.doc.id ? -1 : 1));
}

/** 搜索浮层里的命中片段：去掉 Markdown 与多余空白，围绕首个命中词截取约 80 字 */
export function docSnippet(content: string, terms: string[], max = 80): string {
  const plain = stripMarkdownForSearch(content).replace(/\s+/g, ' ').trim();
  if (plain.length <= max) return plain;
  const lower = normalizeText(plain);
  let hit = -1;
  for (const term of terms) {
    const at = lower.indexOf(term);
    if (at !== -1 && (hit === -1 || at < hit)) hit = at;
  }
  const start = hit <= 0 ? 0 : Math.max(0, hit - Math.floor(max / 3));
  const end = Math.min(plain.length, start + max);
  return `${start > 0 ? '…' : ''}${plain.slice(start, end)}${end < plain.length ? '…' : ''}`;
}
