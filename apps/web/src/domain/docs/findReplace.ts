/** 文档查找替换纯函数（M68-02）：大小写不敏感可选；范围按文档正文偏移计算。 */

export interface FindOptions {
  caseSensitive?: boolean;
}

export interface FindMatch {
  start: number;
  end: number;
  line: number;
}

export function findMatches(text: string, query: string, opts?: FindOptions): FindMatch[] {
  if (query.length === 0) return [];
  const hay = opts?.caseSensitive ? text : text.toLowerCase();
  const needle = opts?.caseSensitive ? query : query.toLowerCase();
  const out: FindMatch[] = [];
  let from = 0;
  let line = 1;
  let counted = 0;
  while (from <= hay.length - needle.length) {
    const idx = hay.indexOf(needle, from);
    if (idx < 0) break;
    for (let i = counted; i < idx; i++) if (text.charCodeAt(i) === 10) line += 1;
    counted = idx;
    out.push({ start: idx, end: idx + query.length, line });
    from = idx + Math.max(1, needle.length);
  }
  return out;
}

/** 替换单个命中；原样返回匹配的文本（不展开 $1 等） */
export function replaceMatch(text: string, match: FindMatch, replacement: string): string {
  return text.slice(0, match.start) + replacement + text.slice(match.end);
}

export function replaceAllMatches(text: string, query: string, replacement: string, opts?: FindOptions): { text: string; count: number } {
  const matches = findMatches(text, query, opts);
  if (matches.length === 0) return { text, count: 0 };
  let out = '';
  let at = 0;
  for (const m of matches) {
    out += text.slice(at, m.start) + replacement;
    at = m.end;
  }
  out += text.slice(at);
  return { text: out, count: matches.length };
}

/** 命中是否落在标题（标题匹配单独提示「标题命中」，不滚动） */
export function titleHasMatch(title: string, query: string, opts?: FindOptions): boolean {
  return findMatches(title, query, opts).length > 0;
}
