/** 粘贴转换的行内渲染与文本工具（M67-03）：转义、空白折叠、代码围栏、行内节点白名单。 */
import { classifyLink } from './markdown.ts';
import { textContent, type HtmlElement, type HtmlNode } from './html.ts';

export interface PasteCtx {
  droppedImages: number;
  degradedTables: number;
}

export const SKIP_TAGS = new Set([
  'script','style','head','meta','link','title','iframe','object','embed','svg','noscript','template','canvas','audio',
  'video','form','button','select','textarea','map','area',
]);

const BLOCK_TAGS = new Set([
  'address','article','aside','blockquote','center','dd','details','div','dl','dt','fieldset','figcaption','figure',
  'footer','h1','h2','h3','h4','h5','h6','header','hr','li','main','nav','ol','p','pre','section','summary','table',
  'tbody','td','tfoot','th','thead','tr','ul',
]);

export function isElement(node: HtmlNode): node is HtmlElement {
  return node.type === 'element';
}

export function escapeText(text: string): string {
  return text.replace(/([\\`*_[\]~<>])/g, '\\$1');
}

export function collapseWs(text: string): string {
  return text.replace(/\u00a0/g, ' ').replace(/[ \t\r\n\f]+/g, ' ');
}

/** 纯文本粘贴归一：CRLF/CR → LF，去行尾空白 */
export function normalizePlainText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n');
}

export function fenceFor(content: string): string {
  let longest = 0;
  for (const m of content.matchAll(/`+/g)) longest = Math.max(longest, m[0].length);
  return '`'.repeat(Math.max(3, longest + 1));
}

function inlineCode(raw: string): string {
  const fence = '`'.repeat(Math.max(1, longestRun(raw) + 1));
  const pad = raw.startsWith('`') || raw.endsWith('`') ? ' ' : '';
  return `${fence}${pad}${raw.replace(/\n/g, ' ')}${pad}${fence}`;
}

function longestRun(text: string): number {
  let longest = 0;
  for (const m of text.matchAll(/`+/g)) longest = Math.max(longest, m[0].length);
  return longest;
}

export function languageOf(el: HtmlElement): string {
  const cls = el.attrs.class ?? '';
  const m = /(?:^|\s)(?:language|lang)-([\w#+.-]+)/i.exec(cls);
  if (m?.[1]) return m[1];
  const code = el.children.find((c): c is HtmlElement => isElement(c) && c.tag === 'code');
  if (code) {
    const m2 = /(?:^|\s)(?:language|lang)-([\w#+.-]+)/i.exec(code.attrs.class ?? '');
    if (m2?.[1]) return m2[1];
  }
  return '';
}

export function renderInline(nodes: HtmlNode[], ctx: PasteCtx): string {
  let out = '';
  for (const node of nodes) {
    if (node.type === 'text') {
      out += escapeText(collapseWs(node.text));
      continue;
    }
    const tag = node.tag;
    if (SKIP_TAGS.has(tag)) continue;
    if (tag === 'br') {
      out += '\n';
      continue;
    }
    if (tag === 'img') {
      const src = (node.attrs.src ?? '').trim();
      const alt = escapeText(collapseWs(node.attrs.alt ?? '').trim());
      if (src.toLowerCase().startsWith('attachment:')) out += `![${alt}](${src})`;
      else ctx.droppedImages += 1;
      continue;
    }
    if (tag === 'input') continue;
    if (tag === 'strong' || tag === 'b') {
      // Google Docs 整页包裹的无样式 <b id="docs-internal-guid-…"> 视为透明容器
      if (tag === 'b' && (node.attrs.id ?? '').startsWith('docs-internal-guid')) {
        out += renderInline(node.children, ctx);
        continue;
      }
      const inner = renderInline(node.children, ctx).trim();
      if (inner.length > 0) out += `**${inner}**`;
      continue;
    }
    if (tag === 'em' || tag === 'i') {
      const inner = renderInline(node.children, ctx).trim();
      if (inner.length > 0) out += `*${inner}*`;
      continue;
    }
    if (tag === 'del' || tag === 's' || tag === 'strike') {
      const inner = renderInline(node.children, ctx).trim();
      if (inner.length > 0) out += `~~${inner}~~`;
      continue;
    }
    if (tag === 'code') {
      out += inlineCode(textContent(node, false));
      continue;
    }
    if (tag === 'a') {
      const href = (node.attrs.href ?? '').trim();
      const label = renderInline(node.children, ctx).trim();
      const kind = classifyLink(href).kind;
      const allowed = kind === 'external' || kind === 'mailto' || kind === 'note' || kind === 'doc' || kind === 'attachment';
      if (href.length > 0 && allowed) out += `[${label || escapeText(href)}](${href.replace(/\)/g, '%29')})`;
      else out += label || escapeText(href);
      continue;
    }
    const inner = renderInline(node.children, ctx);
    if (BLOCK_TAGS.has(tag)) {
      const trimmed = inner.trim();
      if (trimmed.length > 0) out += `${out.length > 0 && !out.endsWith('\n') && !out.endsWith(' ') ? ' ' : ''}${trimmed}`;
    } else {
      out += inner;
    }
  }
  return out;
}

