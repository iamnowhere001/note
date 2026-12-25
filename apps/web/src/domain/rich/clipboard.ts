/** 剪贴板 HTML → 笔记轻标记富文本：只保留编辑器支持的块与行内格式（有序 / 无序列表、加粗、下划线、删除线、分割线），
 *  其余标签降级为文字。纯函数、零 DOM 依赖，便于单测。 */
import { parseHtml, type HtmlElement, type HtmlNode } from '../docs/html.ts';
import { escapeRichText } from './richText.ts';

const MAX_HTML_CHARS = 2_000_000;

const SKIP_TAGS = new Set([
  'script', 'style', 'head', 'meta', 'link', 'title', 'iframe', 'object', 'embed', 'svg', 'noscript',
  'template', 'canvas', 'audio', 'video', 'form', 'button', 'select', 'textarea', 'img', 'input',
]);

const BLOCK_TAGS = new Set([
  'p', 'div', 'section', 'article', 'blockquote', 'pre', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'header', 'footer', 'main', 'aside', 'figure', 'figcaption', 'address', 'dl', 'dt', 'dd',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th',
]);

interface Marks {
  bold: boolean;
  underline: boolean;
  strike: boolean;
}

const NO_MARKS: Marks = { bold: false, underline: false, strike: false };

function isElement(node: HtmlNode): node is HtmlElement {
  return node.type === 'element';
}

function marksFor(el: HtmlElement, parent: Marks): Marks {
  const tag = el.tag;
  const docsWrapper = tag === 'b' && (el.attrs.id ?? '').startsWith('docs-internal-guid');
  const style = (el.attrs.style ?? '').toLowerCase();
  return {
    bold: parent.bold || ((tag === 'strong' || tag === 'b') && !docsWrapper) || /font-weight\s*:\s*(bold|bolder|[6-9]00)/.test(style),
    underline: parent.underline || tag === 'u' || tag === 'ins' || /text-decoration[^;]*underline/.test(style),
    strike:
      parent.strike || tag === 's' || tag === 'strike' || tag === 'del' || /text-decoration[^;]*line-through/.test(style),
  };
}

/** 给每行核心文字套上标记，首尾空白留在标记外，避免空格把分隔符挤断 */
function wrapMarks(text: string, marks: Marks): string {
  if (!marks.bold && !marks.underline && !marks.strike) return text;
  return text
    .split('\n')
    .map((line) => {
      const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(line);
      if (!m || (m[2] ?? '').length === 0) return line;
      const lead = m[1] ?? '';
      let core = m[2] ?? '';
      const trail = m[3] ?? '';
      if (marks.strike) core = `~~${core}~~`;
      if (marks.underline) core = `__${core}__`;
      if (marks.bold) core = `**${core}**`;
      return `${lead}${core}${trail}`;
    })
    .join('\n');
}

function collapseSpace(text: string): string {
  return text.replace(/\u00a0/g, ' ').replace(/[ \t\r\n\f]+/g, ' ');
}

function inlineText(nodes: HtmlNode[], marks: Marks): string {
  let out = '';
  for (const node of nodes) {
    if (node.type === 'text') {
      out += wrapMarks(escapeRichText(collapseSpace(node.text)), marks);
      continue;
    }
    const tag = node.tag;
    if (SKIP_TAGS.has(tag)) continue;
    if (tag === 'br') {
      out += '\n';
      continue;
    }
    if (BLOCK_TAGS.has(tag)) {
      const inner = inlineText(node.children, marks);
      if (inner.trim().length > 0) out += (out.length > 0 && !out.endsWith('\n') ? '\n' : '') + inner;
      continue;
    }
    out += inlineText(node.children, marksFor(node, marks));
  }
  return out;
}

function renderList(el: HtmlElement, ordered: boolean, lines: string[]): void {
  const start = Number.parseInt(el.attrs.start ?? '', 10);
  let index = ordered && Number.isFinite(start) && start > 0 ? start : 1;
  for (const child of el.children) {
    if (!isElement(child)) continue;
    if (child.tag === 'ul' || child.tag === 'ol') {
      renderList(child, child.tag === 'ol', lines);
      continue;
    }
    if (child.tag !== 'li') continue;
    const nested: HtmlElement[] = [];
    const inlineNodes: HtmlNode[] = [];
    for (const c of child.children) {
      if (isElement(c) && (c.tag === 'ul' || c.tag === 'ol')) nested.push(c);
      else inlineNodes.push(c);
    }
    const marker = ordered ? `${index}. ` : '- ';
    index += 1;
    const parts = inlineText(inlineNodes, NO_MARKS)
      .split('\n')
      .map((line) => line.replace(/^[ \t]+|[ \t]+$/g, ''));
    if (parts.length > 0 && parts[0] !== undefined) lines.push(`${marker}${parts[0]}`);
    else lines.push(marker.trimEnd());
    for (const extra of parts.slice(1)) if (extra.length > 0) lines.push(extra);
    for (const n of nested) renderList(n, n.tag === 'ol', lines);
  }
}

function renderBlocks(nodes: HtmlNode[], lines: string[]): void {
  let pending = '';
  const flush = () => {
    if (pending.length === 0) return;
    for (const part of pending.split('\n')) lines.push(part);
    pending = '';
  };
  for (const node of nodes) {
    if (node.type === 'text') {
      if (node.text.trim().length === 0) continue;
      pending += inlineText([node], NO_MARKS);
      continue;
    }
    const tag = node.tag;
    if (SKIP_TAGS.has(tag)) continue;
    if (tag === 'br') {
      pending += '\n';
      continue;
    }
    if (tag === 'ul' || tag === 'ol') {
      flush();
      renderList(node, tag === 'ol', lines);
      continue;
    }
    if (tag === 'hr') {
      flush();
      lines.push('---');
      continue;
    }
    if (BLOCK_TAGS.has(tag)) {
      flush();
      renderBlocks(node.children, lines);
      continue;
    }
    pending += inlineText([node], NO_MARKS);
  }
  flush();
}

function cleanLines(lines: string[]): string[] {
  const out: string[] = [];
  for (const raw of lines) {
    const line = raw.replace(/^[ \t]+|[ \t]+$/g, '');
    if (line.length === 0 && (out.length === 0 || out[out.length - 1] === '')) continue;
    out.push(line);
  }
  while (out[out.length - 1] === '') out.pop();
  return out;
}

/** 剪贴板 HTML → 轻标记文本；无可用内容或超出保护上限时返回空串（调用方回退纯文本） */
export function clipboardHtmlToMarkup(html: string): string {
  if (!html || html.length > MAX_HTML_CHARS) return '';
  try {
    const parsed = parseHtml(html);
    if (parsed.overflow) return '';
    const lines: string[] = [];
    renderBlocks(parsed.root.children, lines);
    return cleanLines(lines).join('\n');
  } catch {
    return '';
  }
}
