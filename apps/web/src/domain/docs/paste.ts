/** HTML → Markdown 粘贴转换（M67-03）：白名单结构保真、安全降级、超限回退纯文本并提示。 */
import { DEFAULT_MAX_HTML_NODES, parseHtml, textContent, type HtmlElement, type HtmlNode } from './html.ts';
import { alignAttribute, alignMarker, cssTextAlign, type StoredBlockAlign } from './blockAlign.ts';
import { collapseWs, escapeText, fenceFor, languageOf, renderInline, SKIP_TAGS, type PasteCtx } from './paste-inline.ts';
import { renderList } from './paste-list.ts';
import { renderTable } from './paste-table.ts';

export const PASTE_LIMITS = {
  maxHtmlChars: 2_000_000,
  maxTextChars: 1_000_000,
  maxNodes: DEFAULT_MAX_HTML_NODES,
} as const;

export type PasteNotice =
  | 'html-too-large'
  | 'html-too-complex'
  | 'text-truncated'
  | 'tables-degraded'
  | 'images-dropped';

export interface PasteInput {
  html?: string | null;
  text?: string;
  /** ⌘⇧V 或代码块内：原样纯文本 */
  forcePlain?: boolean;
}

export interface PasteResult {
  markdown: string;
  notices: PasteNotice[];
  droppedImages: number;
  mode: 'html' | 'plain';
}


function isElement(node: HtmlNode): node is HtmlElement {
  return node.type === 'element';
}

/** 纯文本粘贴归一：CRLF/CR → LF，去行尾空白 */
export function normalizePlainText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n');
}

function renderBlocks(nodes: HtmlNode[], ctx: PasteCtx): string[] {
  const blocks: string[] = [];
  for (const node of nodes) {
    if (node.type === 'text') {
      const trimmed = collapseWs(node.text).trim();
      if (trimmed.length > 0) blocks.push(escapeText(trimmed));
      continue;
    }
    blocks.push(...renderBlock(node, ctx, 0));
  }
  return blocks.filter((b) => b.trim().length > 0);
}

/** 粘贴对齐（ADR-0063）：style 里出现 text-align 时以 style 为准（left 清空），否则读 align 属性 */
function alignOfElement(el: HtmlElement): StoredBlockAlign | null {
  const style = el.attrs.style ?? '';
  if (/(?:^|;)\s*text-align\s*:/i.test(style)) return cssTextAlign(style);
  return alignAttribute(el.attrs.align);
}

function renderBlock(el: HtmlElement, ctx: PasteCtx, depth: number): string[] {
  const tag = el.tag;
  if (SKIP_TAGS.has(tag)) return [];
  const hMatch = /^h([1-6])$/.exec(tag);
  if (hMatch) {
    const text = renderInline(el.children, ctx).replace(/\n+/g, ' ').trim();
    const align = alignOfElement(el);
    return text.length > 0 ? [`${'#'.repeat(Number(hMatch[1]))} ${text}${align ? alignMarker(align) : ''}`] : [];
  }
  if (tag === 'p') {
    const text = renderInline(el.children, ctx).trim();
    const align = alignOfElement(el);
    return text.length > 0 ? [`${text}${align ? alignMarker(align) : ''}`] : [];
  }
  if (tag === 'hr') return ['---'];
  if (tag === 'pre') {
    const raw = textContent(el, false).replace(/\r\n?/g, '\n').replace(/^\n+|\n+$/g, '');
    if (raw.trim().length === 0) return [];
    const fence = fenceFor(raw);
    const lang = languageOf(el);
    return [`${fence}${lang}\n${raw}\n${fence}`];
  }
  if (tag === 'blockquote') {
    const inner = renderBlocks(el.children, ctx).join('\n\n');
    if (inner.trim().length === 0) return [];
    return [
      inner
        .split('\n')
        .map((line) => (line.length > 0 ? `> ${line}` : '>'))
        .join('\n'),
    ];
  }
  if (tag === 'ul' || tag === 'ol') {
    const list = renderList(el, ctx, depth);
    return list.trim().length > 0 ? [list] : [];
  }
  if (tag === 'table') return renderTable(el, ctx);
  if (tag === 'dl') {
    const out: string[] = [];
    for (const child of el.children) {
      if (!isElement(child)) continue;
      if (child.tag === 'dt') {
        const t = renderInline(child.children, ctx).trim();
        if (t) out.push(`**${t}**`);
      } else if (child.tag === 'dd') {
        out.push(...renderBlocks(child.children, ctx));
      }
    }
    return out;
  }
  if (tag === 'br') return [];
  const nested = renderBlocks(el.children, ctx);
  if (nested.length > 0) return nested;
  const inline = renderInline([el], ctx).trim();
  return inline.length > 0 ? [inline] : [];
}

function truncateText(text: string, max: number, notices: PasteNotice[]): string {
  if (text.length <= max) return text;
  if (!notices.includes('text-truncated')) notices.push('text-truncated');
  return text.slice(0, max);
}

/** 粘贴入口：HTML 优先转 Markdown；无 HTML/强制纯文本/超限时回退纯文本；返回降级提示 */
export function convertPaste(input: PasteInput): PasteResult {
  const notices: PasteNotice[] = [];
  const text = normalizePlainText(input.text ?? '');
  if (input.forcePlain) {
    return { markdown: truncateText(text, PASTE_LIMITS.maxTextChars, notices), notices, droppedImages: 0, mode: 'plain' };
  }
  const html = input.html ?? '';
  if (html.trim().length === 0) {
    return { markdown: truncateText(text, PASTE_LIMITS.maxTextChars, notices), notices, droppedImages: 0, mode: 'plain' };
  }
  if (html.length > PASTE_LIMITS.maxHtmlChars) {
    notices.push('html-too-large');
    const fallback = normalizePlainText(text.length > 0 ? text : textContent(parseHtml(html, 5000).root));
    return { markdown: truncateText(fallback, PASTE_LIMITS.maxTextChars, notices), notices, droppedImages: 0, mode: 'plain' };
  }
  const parsed = parseHtml(html);
  if (parsed.overflow || parsed.nodeCount > PASTE_LIMITS.maxNodes) {
    notices.push('html-too-complex');
    const fallback = normalizePlainText(text.length > 0 ? text : textContent(parsed.root));
    return { markdown: truncateText(fallback, PASTE_LIMITS.maxTextChars, notices), notices, droppedImages: 0, mode: 'plain' };
  }
  const ctx: PasteCtx = { droppedImages: 0, degradedTables: 0 };
  const blocks = renderBlocks(parsed.root.children, ctx);
  let markdown = blocks.join('\n\n').trim();
  if (markdown.length === 0 && text.trim().length > 0) markdown = normalizePlainText(text).trim();
  if (ctx.degradedTables > 0) notices.push('tables-degraded');
  if (ctx.droppedImages > 0) notices.push('images-dropped');
  markdown = truncateText(markdown, PASTE_LIMITS.maxTextChars, notices);
  return { markdown, notices, droppedImages: ctx.droppedImages, mode: 'html' };
}