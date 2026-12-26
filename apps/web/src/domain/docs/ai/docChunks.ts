/**
 * 文档分块与检索（M104-07 · 方案 v2 §7.4 / §7.5）：把文档 Markdown 按标题分节、超长按段落切成 ≤800 字的分块；
 * 文档要点出站用「截断正文」（≤4000：前 2400 + 中略 + 后 1600），文档问答出站用「本机检索的 top 3 分块」（每块 ≤800，总 ≤2400）。
 * 纯函数、零依赖；分块标题在同一篇文档里保证互不相同（引用校验按标题逐字比对）。
 */
export const DOC_CHUNK_MAX = 800;
export const DOC_QA_CHUNK_LIMIT = 3;
export const DOC_QA_TOTAL_MAX = DOC_CHUNK_MAX * DOC_QA_CHUNK_LIMIT;
export const DOC_DIGEST_MAX = 4000;
export const DOC_DIGEST_HEAD = 2400;
export const DOC_DIGEST_TAIL = 1600;

const HEADING_RE = /^(#{1,6})\s+(.+?)\s*#*\s*$/;
const HEADING_ONLY_MAX = 120;
const MIDDLE = '\n……（中略）……\n';

export const CHUNK_HEADING_START = '开头';
export const CHUNK_HEADING_BODY = '正文';

/** 续块标题（「标题（续2）」）归并回原小节标题，供问答引用 chip 定位正文 */
export function chunkBaseHeading(label: string): string {
  return label.replace(/（续\d+）$/, '');
}

export interface DocChunk {
  id: string;
  /** 小节标题：取自最近的 Markdown 标题；无标题的段落在本篇内用「开头 / 正文」兜底，重名追加序号 */
  heading: string;
  text: string;
}

export function clipDocForDigest(content: string, max = DOC_DIGEST_MAX): string {
  const text = content.trim();
  if (text.length <= max) return text;
  const tailLen = Math.max(0, max - DOC_DIGEST_HEAD - MIDDLE.length);
  return `${text.slice(0, DOC_DIGEST_HEAD)}${MIDDLE}${tailLen > 0 ? text.slice(-tailLen) : ''}`;
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`~]/g, '')
    .trim();
}

/** 把一段正文按空行分段，再聚合成每块 ≤ max 的分块；单段超长硬切 */
function splitBody(body: string, max = DOC_CHUNK_MAX): string[] {
  const trimmed = body.trim();
  if (trimmed.length === 0) return [];
  if (trimmed.length <= max) return [trimmed];
  const paragraphs = trimmed.split(/\n{2,}/).map((p) => p.trim()).filter((p) => p.length > 0);
  const parts: string[] = [];
  let buffer = '';
  const flush = () => {
    if (buffer.trim().length > 0) parts.push(buffer.trim());
    buffer = '';
  };
  for (const para of paragraphs) {
    if (para.length > max) {
      flush();
      for (let i = 0; i < para.length; i += max) parts.push(para.slice(i, i + max));
      continue;
    }
    const next = buffer.length === 0 ? para : `${buffer}\n\n${para}`;
    if (next.length > max) {
      flush();
      buffer = para;
    } else {
      buffer = next;
    }
  }
  flush();
  return parts;
}

/** 按 Markdown 标题分节并切块：空正文返回 []；代码围栏里的 # 不算标题 */
export function splitDocChunks(content: string): DocChunk[] {
  const source = content.replace(/\r\n?/g, '\n');
  if (source.trim().length === 0) return [];
  const lines = source.split('\n');
  const sections: Array<{ heading: string; lines: string[] }> = [];
  let current = { heading: '', lines: [] as string[] };
  let inFence = false;
  const push = () => {
    if (current.heading.length > 0 || current.lines.some((line) => line.trim().length > 0)) sections.push(current);
  };
  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    const match = inFence ? null : HEADING_RE.exec(line);
    if (match) {
      push();
      current = { heading: stripInlineMarkdown(match[2] ?? '').slice(0, HEADING_ONLY_MAX), lines: [] };
      continue;
    }
    current.lines.push(line);
  }
  push();

  const chunks: DocChunk[] = [];
  const used = new Map<string, number>();
  const uniqueHeading = (raw: string): string => {
    const count = (used.get(raw) ?? 0) + 1;
    used.set(raw, count);
    return count === 1 ? raw : `${raw}（${count}）`;
  };
  for (const section of sections) {
    const base = section.heading.length > 0 ? section.heading : chunks.length === 0 ? '开头' : '正文';
    const parts = splitBody(section.lines.join('\n'));
    if (parts.length === 0) continue;
    if (parts.length === 1) {
      chunks.push({ id: `c${chunks.length}`, heading: uniqueHeading(base), text: parts[0] ?? '' });
      continue;
    }
    parts.forEach((part, index) => {
      const suffix = index === 0 ? '' : `（续${index + 1}）`;
      chunks.push({ id: `c${chunks.length}`, heading: uniqueHeading(`${base}${suffix}`), text: part });
    });
  }
  return chunks;
}

/** 检索词：中文连续段取相邻二元组 + 英文 / 数字词（小写、长度 ≥ 3） */
function questionTerms(question: string): string[] {
  const terms = new Set<string>();
  const ascii = question.toLowerCase().match(/[a-z0-9]{3,}/g) ?? [];
  for (const word of ascii) terms.add(word);
  const runs = question.match(/[\u4e00-\u9fff]+/g) ?? [];
  for (const run of runs) {
    if (run.length === 1) continue;
    for (let i = 0; i + 1 < run.length; i += 1) terms.add(run.slice(i, i + 2));
  }
  return [...terms];
}

function scoreChunk(terms: readonly string[], chunk: DocChunk): number {
  if (terms.length === 0) return 0;
  const haystack = `${chunk.heading}\n${chunk.text}`.toLowerCase();
  let score = 0;
  for (const term of terms) {
    let from = 0;
    for (;;) {
      const at = haystack.indexOf(term, from);
      if (at < 0) break;
      score += 1;
      from = at + term.length;
    }
  }
  return score;
}

/** 本机检索 top 3 分块：按问题词命中次数排序（同分取靠前）；文档不空时至少回 1 块 */
export function pickTopChunks(chunks: readonly DocChunk[], question: string, limit = DOC_QA_CHUNK_LIMIT): DocChunk[] {
  if (chunks.length === 0) return [];
  const terms = questionTerms(question);
  const ranked = chunks
    .map((chunk, index) => ({ chunk, index, score: scoreChunk(terms, chunk) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, Math.max(1, limit))
    .map((row) => row.chunk);
  return ranked;
}

/** 文末「问问这篇文档」的两个建议问句：优先用真实小节标题，没有标题时给通读向问题 */
export function suggestDocQuestions(chunks: readonly DocChunk[]): [string, string] {
  const heading = chunks.find((c) => c.heading !== '开头' && c.heading !== '正文')?.heading;
  if (heading) return ['这篇文档主要在说什么？', `「${heading}」讲了什么？`];
  return ['这篇文档主要在说什么？', '最后一段说了什么？'];
}