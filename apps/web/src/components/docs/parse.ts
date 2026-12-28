/** 文档 Markdown → mdast 解析（M67-01，懒加载）：TOC/锚点/脚注编号与定义表一次解析产出。 */
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import { createSlugger } from '../../domain/docs/markdown.ts';
import type { StoredBlockAlign } from '../../domain/docs/blockAlign.ts';
import { remarkBlockAlign } from './remarkBlockAlign.ts';
import { remarkInlineMarks } from './remarkInlineMarks.ts';

/** 结构化节点视图：只保留渲染需要的字段，避免 remark-math 等扩展类型侵入 */
export interface MdNode {
  type: string;
  value?: string;
  depth?: number;
  ordered?: boolean;
  start?: number | null;
  spread?: boolean;
  checked?: boolean | null;
  lang?: string | null;
  meta?: string | null;
  align?: Array<'left' | 'right' | 'center' | null> | null;
  url?: string;
  title?: string | null;
  alt?: string | null;
  identifier?: string;
  label?: string | null;
  /** 行内格式白名单（ADR-0057）：textColor / textBg 的 #rrggbb 颜色 */
  color?: string;
  /** 块级对齐（ADR-0063）：段落 / 标题的非默认对齐 */
  blockAlign?: StoredBlockAlign;
  referenceType?: string;
  children?: MdNode[];
}

export interface TocEntry {
  id: string;
  depth: number;
  text: string;
}

export interface ParsedDoc {
  tree: MdNode;
  toc: TocEntry[];
  headingIds: Map<MdNode, string>;
  definitions: Map<string, { url: string; title: string | null }>;
  footnotes: Map<string, number>;
  /** 全文纯文本（去 Markdown 标记，含标题） */
  plainText: string;
}

const processor = unified().use(remarkParse).use(remarkGfm).use(remarkMath).use(remarkInlineMarks).use(remarkBlockAlign);

function isNode(v: unknown): v is MdNode {
  return typeof v === 'object' && v !== null && typeof (v as { type?: unknown }).type === 'string';
}

function asChildren(node: MdNode): MdNode[] {
  return Array.isArray(node.children) ? node.children : [];
}

/** 节点纯文本（标题/链接标签/图片 alt 等） */
export function plainTextOf(node: MdNode): string {
  if (node.type === 'text' || node.type === 'inlineCode' || node.type === 'code' || node.type === 'html' || node.type === 'math' || node.type === 'inlineMath') {
    return node.value ?? '';
  }
  if (node.type === 'image') return node.alt ?? '';
  if (node.type === 'break') return ' ';
  return asChildren(node).map(plainTextOf).join('');
}

function collectPlain(node: MdNode, out: string[]): void {
  if (node.type === 'code' || node.type === 'html' || node.type === 'math') {
    if (node.type === 'code') out.push(node.value ?? '');
    return;
  }
  if (node.type === 'inlineCode' || node.type === 'text' || node.type === 'inlineMath') {
    out.push(node.value ?? '');
    return;
  }
  if (node.type === 'image') {
    out.push(node.alt ?? '');
    return;
  }
  for (const child of asChildren(node)) collectPlain(child, out);
  if (node.type === 'paragraph' || node.type === 'heading' || node.type === 'listItem' || node.type === 'blockquote' || node.type === 'tableCell') out.push('\n');
}

/** 去 Markdown 标记的全文纯文本（用于字数与本地搜索） */
export function plainTextOfTree(tree: MdNode): string {
  const out: string[] = [];
  collectPlain(tree, out);
  return out.join('').replace(/\n+/g, '\n').trim();
}

/** CJK 标点所在区块（符号与标点、竖排 / 兼容 / 小写变体、全半角形式）；只取其中 P/S 类字符 */
const CJK_PUNCT_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0x3000, 0x303f],
  [0xfe10, 0xfe1f],
  [0xfe30, 0xfe4f],
  [0xfe50, 0xfe6f],
  [0xff00, 0xffef],
];
const PUNCT_OR_SYMBOL = /[\p{P}\p{S}]/u;

function isCjkPunctuation(ch: string | undefined): boolean {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  if (!CJK_PUNCT_RANGES.some(([lo, hi]) => code >= lo && code <= hi)) return false;
  return PUNCT_OR_SYMBOL.test(ch);
}

interface MaskedSource {
  source: string;
  restore: Map<string, string>;
}

/**
 * CommonMark 的强调贴边规则把中文标点当标点，导致 `**……。**后文`、`中文**「引号」**` 不识别为强调；
 * 解析前把紧贴 `*` 的 CJK 标点换成等长 PUA 占位符，解析后再原样还原（文本与偏移长度不变）。
 */
function maskCjkEmphasis(source: string): MaskedSource {
  if (!source.includes('*')) return { source, restore: new Map() };
  const targets = new Set<number>();
  for (const match of source.matchAll(/\*+/g)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    if (isCjkPunctuation(source[start - 1])) targets.add(start - 1);
    if (isCjkPunctuation(source[end])) targets.add(end);
  }
  if (targets.size === 0) return { source, restore: new Map() };
  const taken = new Set(source.match(/[\uE000-\uF8FF]/g) ?? []);
  const restore = new Map<string, string>();
  const placeholders = new Map<string, string>();
  let next = 0xe000;
  const placeholderOf = (ch: string): string => {
    const existing = placeholders.get(ch);
    if (existing) return existing;
    while (next <= 0xf8ff && taken.has(String.fromCharCode(next))) next++;
    const placeholder = String.fromCharCode(next++);
    taken.add(placeholder);
    placeholders.set(ch, placeholder);
    restore.set(placeholder, ch);
    return placeholder;
  };
  let out = '';
  for (let i = 0; i < source.length; i++) {
    const ch = source[i] ?? '';
    out += targets.has(i) ? placeholderOf(ch) : ch;
  }
  return { source: out, restore };
}

function restoreText(text: string, restore: Map<string, string>): string {
  return text.replace(/[\uE000-\uF8FF]/g, (ch) => restore.get(ch) ?? ch);
}

function restoreStrings(value: unknown, restore: Map<string, string>): void {
  if (Array.isArray(value)) {
    for (const item of value) restoreStrings(item, restore);
    return;
  }
  if (typeof value !== 'object' || value === null) return;
  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    const item = record[key];
    if (typeof item === 'string') record[key] = restoreText(item, restore);
    else restoreStrings(item, restore);
  }
}

/** 兼容旧写法 `@[摘要](note:<id>)`：按行改写成标准链接；代码围栏内原样保留 */
export function normalizeLegacyNoteRefs(source: string): string {
  // 绝大多数文档不含旧引用语法：整篇仍逐行扫描没有意义，直接原样返回
  if (!source.includes('@[')) return source;
  let fence: { char: string; len: number } | null = null;
  return source
    .split('\n')
    .map((line) => {
      const marker = /^\s*(`{3,}|~{3,})/.exec(line);
      if (marker?.[1]) {
        const char = marker[1][0] ?? '`';
        const len = marker[1].length;
        if (fence === null) fence = { char, len };
        else if (fence.char === char && len >= fence.len) fence = null;
        return line;
      }
      if (fence !== null) return line;
      return line.replace(/@\[([^\]\n]+)\]\(note:[^)\s]+\)/g, (whole) => whole.slice(1));
    })
    .join('\n');
}

/** 按文档 id 缓存最近解析结果：切回未改动文档或阅读/编辑互切时不再整篇重解析（仅保留最近 2 篇，AST 内存有界） */
const parseCache = new Map<string, { content: string; parsed: ParsedDoc }>();
const PARSE_CACHE_LIMIT = 2;

export function parseDocCached(docId: string, source: string): ParsedDoc {
  const hit = parseCache.get(docId);
  if (hit && hit.content === source) {
    parseCache.delete(docId);
    parseCache.set(docId, hit);
    return hit.parsed;
  }
  const parsed = parseDoc(source);
  parseCache.delete(docId);
  parseCache.set(docId, { content: source, parsed });
  while (parseCache.size > PARSE_CACHE_LIMIT) {
    const oldest = parseCache.keys().next().value;
    if (oldest === undefined) break;
    parseCache.delete(oldest);
  }
  return parsed;
}

export function parseDoc(source: string): ParsedDoc {
  const masked = maskCjkEmphasis(normalizeLegacyNoteRefs(source));
  const raw = processor.runSync(processor.parse(masked.source)) as unknown;
  if (!isNode(raw)) throw new Error('markdown parse failed');
  if (masked.restore.size > 0) restoreStrings(raw, masked.restore);
  const tree = raw;
  const slug = createSlugger();
  const headingIds = new Map<MdNode, string>();
  const toc: TocEntry[] = [];
  const definitions = new Map<string, { url: string; title: string | null }>();
  const footnoteDefs: string[] = [];
  const footnoteSeen = new Set<string>();

  const visit = (node: MdNode): void => {
    if (node.type === 'heading') {
      const text = plainTextOf(node).trim();
      const id = slug(text);
      headingIds.set(node, id);
      if ((node.depth ?? 1) <= 4) toc.push({ id, depth: node.depth ?? 1, text });
    } else if (node.type === 'definition' && typeof node.identifier === 'string' && typeof node.url === 'string') {
      definitions.set(node.identifier.toLowerCase(), { url: node.url, title: node.title ?? null });
    } else if (node.type === 'footnoteDefinition' && typeof node.identifier === 'string') {
      if (!footnoteSeen.has(node.identifier)) {
        footnoteSeen.add(node.identifier);
        footnoteDefs.push(node.identifier);
      }
    }
    for (const child of asChildren(node)) visit(child);
  };
  visit(tree);
  const footnotes = new Map<string, number>();
  footnoteDefs.forEach((id, i) => footnotes.set(id, i + 1));

  return { tree, toc, headingIds, definitions, footnotes, plainText: plainTextOfTree(tree) };
}