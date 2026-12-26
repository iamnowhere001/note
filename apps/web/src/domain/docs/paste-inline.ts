/** 粘贴转换的行内渲染与文本工具（M67-03）：转义、空白折叠、代码围栏、行内节点白名单（含 ADR-0057 行内格式）。 */
import { cssColorToHex, DEFAULT_MARK_BG } from './inlineMarks.ts';
import { classifyLink } from './markdown.ts';
import { textContent, type HtmlElement, type HtmlNode } from './html.ts';

export interface PasteCtx {
  droppedImages: number;
  degradedTables: number;
}

/** 当前生效的行内格式（用于嵌套 span/font/u 去重，避免同色重复包裹） */
interface InlineStyleState {
  color: string | null;
  bg: string | null;
  underline: boolean;
}

const NO_STYLE: InlineStyleState = { color: null, bg: null, underline: false };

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

/** 拆解内联 style 声明为小写属性表（值保留原样，调用方负责颜色解析） */
function styleDecls(el: HtmlElement): Map<string, string> {
  const out = new Map<string, string>();
  for (const part of (el.attrs.style ?? '').split(';')) {
    const i = part.indexOf(':');
    if (i <= 0) continue;
    out.set(part.slice(0, i).trim().toLowerCase(), part.slice(i + 1).trim());
  }
  return out;
}

function styleOfElement(el: HtmlElement, current: InlineStyleState): InlineStyleState {
  const decl = styleDecls(el);
  const color = cssColorToHex(decl.get('color') ?? decl.get('--docs-inline-color') ?? '') ?? current.color;
  const bgValue = decl.get('background-color') ?? decl.get('background') ?? decl.get('--docs-inline-bg') ?? '';
  const bg = cssColorToHex(bgValue) ?? current.bg;
  const decoration = `${decl.get('text-decoration') ?? ''} ${decl.get('text-decoration-line') ?? ''}`.toLowerCase();
  const underline = decoration.includes('underline') ? true : current.underline;
  if (color === current.color && bg === current.bg && underline === current.underline) return current;
  return { color, bg, underline };
}

/** 按当前格式与内部格式的差异包一层白名单内联标签（顺序：u 最外、color 次之、background-color 最内） */
function wrapStyle(inner: string, from: InlineStyleState, to: InlineStyleState): string {
  let out = inner;
  if (to.bg && to.bg !== from.bg) out = `<span style="background-color:${to.bg}">${out}</span>`;
  if (to.color && to.color !== from.color) out = `<span style="color:${to.color}">${out}</span>`;
  if (to.underline && !from.underline) out = `<u>${out}</u>`;
  return out;
}

export function renderInline(nodes: HtmlNode[], ctx: PasteCtx, inherited: InlineStyleState = NO_STYLE): string {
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
    if (tag === 'u') {
      const next: InlineStyleState = { ...inherited, underline: true };
      const inner = renderInline(node.children, ctx, next);
      if (inner.trim().length > 0) out += wrapStyle(inner, inherited, next);
      continue;
    }
    if (tag === 'span' || tag === 'font' || tag === 'mark') {
      const target: InlineStyleState = tag === 'span' ? styleOfElement(node, inherited) : { ...inherited };
      if (tag === 'font') {
        target.color = cssColorToHex(node.attrs.color ?? '') ?? inherited.color;
      } else if (tag === 'mark') {
        const decl = styleDecls(node);
        target.bg = cssColorToHex(decl.get('background-color') ?? decl.get('background') ?? '') ?? DEFAULT_MARK_BG;
      }
      const inner = renderInline(node.children, ctx, target);
      if (inner.trim().length > 0) out += wrapStyle(inner, inherited, target);
      else out += inner;
      continue;
    }
    if (tag === 'strong' || tag === 'b') {
      // Google Docs 整页包裹的无样式 <b id="docs-internal-guid-…"> 视为透明容器
      if (tag === 'b' && (node.attrs.id ?? '').startsWith('docs-internal-guid')) {
        out += renderInline(node.children, ctx, inherited);
        continue;
      }
      const inner = renderInline(node.children, ctx, inherited).trim();
      if (inner.length > 0) out += `**${inner}**`;
      continue;
    }
    if (tag === 'em' || tag === 'i') {
      const inner = renderInline(node.children, ctx, inherited).trim();
      if (inner.length > 0) out += `*${inner}*`;
      continue;
    }
    if (tag === 'del' || tag === 's' || tag === 'strike') {
      const inner = renderInline(node.children, ctx, inherited).trim();
      if (inner.length > 0) out += `~~${inner}~~`;
      continue;
    }
    if (tag === 'code') {
      out += inlineCode(textContent(node, false));
      continue;
    }
    if (tag === 'a') {
      const href = (node.attrs.href ?? '').trim();
      const label = renderInline(node.children, ctx, inherited).trim();
      const kind = classifyLink(href).kind;
      const allowed = kind === 'external' || kind === 'mailto' || kind === 'note' || kind === 'doc' || kind === 'attachment';
      if (href.length > 0 && allowed) out += `[${label || escapeText(href)}](${href.replace(/\)/g, '%29')})`;
      else out += label || escapeText(href);
      continue;
    }
    const inner = renderInline(node.children, ctx, inherited);
    if (BLOCK_TAGS.has(tag)) {
      const trimmed = inner.trim();
      if (trimmed.length > 0) out += `${out.length > 0 && !out.endsWith('\n') && !out.endsWith(' ') ? ' ' : ''}${trimmed}`;
    } else {
      out += inner;
    }
  }
  return out;
}