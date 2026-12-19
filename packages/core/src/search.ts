/**
 * 本地搜索：确定性 CJK bigram 索引 + 精确后过滤（v3.0 §5.8）。
 * 规则：搜索结果必须与「归一化后的暴力子串匹配」完全一致；FTS 只做召回。
 */

export function normalizeText(s: string): string {
  return s.normalize('NFKC').toLowerCase();
}

const CJK_CHAR = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const WORD_CHAR = /[\p{L}\p{N}\p{M}]/u;

function isCjk(ch: string): boolean {
  return CJK_CHAR.test(ch);
}

interface Run {
  kind: 'cjk' | 'word';
  text: string;
}

function splitRuns(normalized: string): Run[] {
  const runs: Run[] = [];
  let kind: Run['kind'] | null = null;
  let buf = '';
  const flush = () => {
    if (kind && buf.length > 0) runs.push({ kind, text: buf });
    buf = '';
    kind = null;
  };
  for (const ch of normalized) {
    if (isCjk(ch)) {
      if (kind !== 'cjk') {
        flush();
        kind = 'cjk';
      }
      buf += ch;
    } else if (WORD_CHAR.test(ch)) {
      if (kind !== 'word') {
        flush();
        kind = 'word';
      }
      buf += ch;
    } else {
      flush();
    }
  }
  flush();
  return runs;
}

function ngrams(chars: string[], n: number): string[] {
  const out: string[] = [];
  for (let i = 0; i + n <= chars.length; i += 1) out.push(chars.slice(i, i + n).join(''));
  return out;
}

/**
 * 生成写入 FTS5 的 search_text：
 * - CJK 连续段 → 重叠二元组（长度 1 时保留单字）；
 * - 非 CJK 连续段 → 长度 ≤ 3 时保留整词，否则生成重叠三元组。
 * 索引 token 只用于召回，最终是否命中一律由后过滤按「子串」判定。
 */
export function buildSearchText(content: string): string {
  const tokens: string[] = [];
  for (const run of splitRuns(normalizeText(content))) {
    const chars = Array.from(run.text);
    if (run.kind === 'word') {
      if (chars.length <= 3) tokens.push(run.text);
      else tokens.push(...ngrams(chars, 3));
    } else if (chars.length === 1) {
      tokens.push(chars[0] as string);
    } else {
      tokens.push(...ngrams(chars, 2));
    }
  }
  return tokens.join(' ');
}

export interface QueryPlan {
  /** FTS5 MATCH 表达式；null 表示没有可交给 FTS 的词（纯单字或 1–2 个拉丁字符），走 LIKE 全表后过滤 */
  fts: string | null;
  /** 归一化后的自由词；每个都必须作为子串出现在归一化正文中（AND） */
  terms: string[];
}

function quoteFts(token: string): string {
  return `"${token.replace(/"/g, '""')}"`;
}

/** 解析搜索框中的自由文本（筛选条件由调用方剥离后传入） */
export function planQuery(query: string): QueryPlan {
  const normalized = normalizeText(query).trim();
  if (normalized.length === 0) return { fts: null, terms: [] };
  const terms = normalized.split(/\s+/u).filter((t) => t.length > 0);
  // 注意：这里按「空白」切词；查询内连续的字母/汉字不切（保持子串语义）
  const ftsParts: string[] = [];
  let hasFts = false;
  for (const term of terms) {
    for (const run of splitRuns(term)) {
      if (run.kind === 'word') {
        const chars = Array.from(run.text);
        if (chars.length < 3) continue; // 1–2 字符走全表后过滤（人少用、保证不漏）
        for (const g of ngrams(chars, 3)) {
          ftsParts.push(quoteFts(g));
          hasFts = true;
        }
      } else {
        const chars = Array.from(run.text);
        if (chars.length === 1) continue; // 单字不交给 bigram 索引，后过滤负责
        for (let i = 0; i + 1 < chars.length; i += 1) {
          ftsParts.push(quoteFts(`${chars[i]}${chars[i + 1]}`));
          hasFts = true;
        }
      }
    }
  }
  return { fts: hasFts ? ftsParts.join(' AND ') : null, terms };
}

/** FTS 召回后的精确校验（也用于 LIKE 路径）：所有词都是归一化正文的子串 */
export function matchesPostFilter(normalizedContent: string, terms: string[]): boolean {
  for (const t of terms) {
    if (!normalizedContent.includes(t)) return false;
  }
  return true;
}

/** 生成 LIKE 扫描用的转义模式（转义 % _ \） */
export function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, (m) => `\\${m}`);
}

export interface SearchFilters {
  terms: string[];
  tag: string | null;
  hasImage: boolean;
  pinnedOnly: boolean;
  after: number | null;
  before: number | null;
}

function parseDateArg(s: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const t = new Date(`${s}T00:00:00`).getTime();
  return Number.isNaN(t) ? null : t;
}

/** 解析搜索框筛选语法：空格分词、`#标签`、`has:image`、`is:pinned`、`after:/before:YYYY-MM-DD` */
export function parseSearchQuery(query: string): SearchFilters {
  const out: SearchFilters = { terms: [], tag: null, hasImage: false, pinnedOnly: false, after: null, before: null };
  for (const tok of query.trim().split(/\s+/u)) {
    if (!tok) continue;
    if (tok.startsWith('#') && tok.length > 1) out.tag = tok;
    else if (tok === 'has:image') out.hasImage = true;
    else if (tok === 'is:pinned') out.pinnedOnly = true;
    else if (tok.startsWith('after:')) out.after = parseDateArg(tok.slice(6));
    else if (tok.startsWith('before:')) out.before = parseDateArg(tok.slice(7));
    else out.terms.push(tok);
  }
  return out;
}

export interface Range {
  start: number;
  end: number;
}

/**
 * 在原文上标出所有命中区间（基于归一化后的匹配，映射回原文的 UTF-16 下标）。
 * 重叠或相邻区间合并。用于高亮，不依赖 FTS 的 snippet()。
 */
export function highlightRanges(content: string, query: string): Range[] {
  const terms = normalizeText(query)
    .trim()
    .split(/\s+/u)
    .filter((t) => t.length > 0);
  if (terms.length === 0) return [];

  // 逐码点归一化并记录映射
  let norm = '';
  const map: Range[] = [];
  let idx = 0;
  for (const ch of content) {
    const n = normalizeText(ch);
    norm += n;
    for (let k = 0; k < n.length; k += 1) map.push({ start: idx, end: idx + ch.length });
    idx += ch.length;
  }

  const ranges: Range[] = [];
  for (const term of terms) {
    let from = 0;
    while (from <= norm.length - term.length) {
      const hit = norm.indexOf(term, from);
      if (hit === -1) break;
      const first = map[hit];
      const last = map[hit + term.length - 1];
      if (first && last) ranges.push({ start: first.start, end: last.end });
      from = hit + 1;
    }
  }
  ranges.sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: Range[] = [];
  for (const r of ranges) {
    const prev = merged[merged.length - 1];
    if (prev && r.start <= prev.end) prev.end = Math.max(prev.end, r.end);
    else merged.push({ ...r });
  }
  return merged;
}

/**
 * 暴力扫描（测试对拍与纯单字/无 FTS 路径使用）。
 * 返回命中的内容下标（不排序要求）。
 */
export function bruteMatches(content: string, query: string): boolean {
  const terms = normalizeText(query)
    .trim()
    .split(/\s+/u)
    .filter((t) => t.length > 0);
  if (terms.length === 0) return true;
  return matchesPostFilter(normalizeText(content), terms);
}
