/** 文档复制管线（M67-03）：Markdown → 语义 HTML + 引用清单 JSON + 三 MIME 剪贴板写入（纯函数为主）。 */
import { classifyLink } from '../../domain/docs/markdown.ts';
import { markColorOf } from './remarkInlineMarks.ts';
import { parseDoc, type MdNode, type ParsedDoc } from './parse.ts';

export const DOC_COPY_JSON_MIME = 'application/x-note-doc+json';

export interface DocCopyRefs {
  notes: string[];
  docs: string[];
}

export interface DocCopyPayload {
  /** Markdown 源（含 note:/doc: 引用，不含文档标题） */
  plain: string;
  /** 语义等价 HTML（无 class/data-*，仅 ADR-0057 / ADR-0063 白名单允许 style 的 color / background-color / text-align） */
  html: string;
  /** application/x-note-doc+json 字符串 */
  json: string;
  refs: DocCopyRefs;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function children(node: MdNode): MdNode[] {
  return Array.isArray(node.children) ? node.children : [];
}

function collectRefs(node: MdNode, refs: DocCopyRefs): void {
  if (node.type === 'link' || node.type === 'definition' || node.type === 'image') {
    const url = (node.url ?? '').trim();
    const lower = url.toLowerCase();
    if (lower.startsWith('note:')) {
      const id = url.slice('note:'.length).trim();
      if (id.length > 0 && !refs.notes.includes(id)) refs.notes.push(id);
    } else if (lower.startsWith('doc:')) {
      const id = (url.slice('doc:'.length).split('#')[0] ?? '').trim();
      if (id.length > 0 && !refs.docs.includes(id)) refs.docs.push(id);
    }
  }
  for (const child of children(node)) collectRefs(child, refs);
}

/** 从 Markdown（或已解析文档）提取引用 id 清单（去重保序） */
export function extractDocRefs(source: string | ParsedDoc): DocCopyRefs {
  const parsed = typeof source === 'string' ? parseDoc(source) : source;
  const refs: DocCopyRefs = { notes: [], docs: [] };
  collectRefs(parsed.tree, refs);
  return refs;
}

function linkAttrs(url: string): string {
  const info = classifyLink(url);
  if (info.kind === 'external') return ` href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer"`;
  if (info.kind === 'mailto' || info.kind === 'note' || info.kind === 'doc' || info.kind === 'attachment') return ` href="${escapeHtml(url)}"`;
  return '';
}

function imageHtml(node: MdNode): string {
  const url = (node.url ?? '').trim();
  const alt = escapeHtml(node.alt ?? '');
  const lower = url.toLowerCase();
  const linkable =
    lower.startsWith('attachment:') || lower.startsWith('note:') || classifyLink(url).kind === 'external';
  if (!linkable) return alt;
  const attrs = linkAttrs(url);
  return `<a${attrs}>${alt || escapeHtml(url)}</a>`;
}

function inlineHtml(nodes: MdNode[], definitions: ParsedDoc['definitions']): string {
  return nodes
    .map((node) => {
      switch (node.type) {
        case 'text':
          return escapeHtml(node.value ?? '');
        case 'strong':
          return `<strong>${inlineHtml(children(node), definitions)}</strong>`;
        case 'emphasis':
          return `<em>${inlineHtml(children(node), definitions)}</em>`;
        case 'delete':
          return `<del>${inlineHtml(children(node), definitions)}</del>`;
        case 'underline':
          return `<u>${inlineHtml(children(node), definitions)}</u>`;
        case 'textColor':
        case 'textBg': {
          const color = markColorOf(node);
          const inner = inlineHtml(children(node), definitions);
          if (!color) return inner;
          const prop = node.type === 'textColor' ? 'color' : 'background-color';
          return `<span style="${prop}:${color}">${inner}</span>`;
        }
        case 'inlineCode':
        case 'inlineMath':
          return `<code>${escapeHtml(node.value ?? '')}</code>`;
        case 'break':
          return '<br>';
        case 'html':
          return escapeHtml(node.value ?? '');
        case 'link': {
          const inner = inlineHtml(children(node), definitions);
          const attrs = linkAttrs(node.url ?? '');
          return attrs ? `<a${attrs}>${inner}</a>` : inner;
        }
        case 'linkReference': {
          const def = node.identifier ? definitions.get(node.identifier.toLowerCase()) : undefined;
          const inner = inlineHtml(children(node), definitions);
          if (!def) return inner;
          const attrs = linkAttrs(def.url);
          return attrs ? `<a${attrs}>${inner}</a>` : inner;
        }
        case 'image':
          return imageHtml(node);
        case 'imageReference': {
          const def = node.identifier ? definitions.get(node.identifier.toLowerCase()) : undefined;
          if (!def) return escapeHtml(node.alt ?? '');
          return imageHtml({ type: 'image', url: def.url, alt: node.alt ?? '' });
        }
        case 'footnoteReference':
          return `<sup>[${escapeHtml(node.identifier ?? '')}]</sup>`;
        default:
          return children(node).length > 0 ? inlineHtml(children(node), definitions) : escapeHtml(node.value ?? '');
      }
    })
    .join('');
}

function blockAlignAttr(node: MdNode): string {
  return node.blockAlign ? ` style="text-align:${node.blockAlign}"` : '';
}

function blocksHtml(nodes: MdNode[], definitions: ParsedDoc['definitions']): string {
  return nodes
    .map((node) => {
      switch (node.type) {
        case 'paragraph':
          return `<p${blockAlignAttr(node)}>${inlineHtml(children(node), definitions)}</p>`;
        case 'heading': {
          const depth = Math.max(1, Math.min(6, node.depth ?? 1));
          const tag = `h${Math.min(6, depth + 1)}`;
          return `<${tag}${blockAlignAttr(node)}>${inlineHtml(children(node), definitions)}</${tag}>`;
        }
        case 'blockquote':
          return `<blockquote>${blocksHtml(children(node), definitions)}</blockquote>`;
        case 'list': {
          const tag = node.ordered ? 'ol' : 'ul';
          const items = children(node)
            .map((item) => {
              const kids = children(item);
              const first = kids[0];
              const isP = first?.type === 'paragraph';
              const body = isP
                ? inlineHtml(children(first), definitions)
                : inlineHtml(kids, definitions);
              const rest = isP ? blocksHtml(kids.slice(1), definitions) : '';
              const box =
                typeof item.checked === 'boolean'
                  ? `<input type="checkbox" disabled${item.checked ? ' checked' : ''}> `
                  : '';
              return `<li${isP ? blockAlignAttr(first) : ''}>${box}${body}${rest}</li>`;
            })
            .join('');
          return `<${tag}>${items}</${tag}>`;
        }
        case 'code':
        case 'math':
          return `<pre><code>${escapeHtml(node.value ?? '')}</code></pre>`;
        case 'table': {
          const rows = children(node);
          const align = node.align ?? [];
          const styleOf = (i: number): string => {
            const a = align[i];
            return a === 'left' || a === 'right' || a === 'center' ? ` align="${a}"` : '';
          };
          const renderRow = (row: MdNode, header: boolean): string => {
            const cellTag = header ? 'th' : 'td';
            const cells = children(row)
              .map((cell, i) => `<${cellTag}${styleOf(i)}>${inlineHtml(children(cell), definitions)}</${cellTag}>`)
              .join('');
            return `<tr>${cells}</tr>`;
          };
          const head = rows[0] ? `<thead>${renderRow(rows[0], true)}</thead>` : '';
          const body = rows.length > 1 ? `<tbody>${rows.slice(1).map((r) => renderRow(r, false)).join('')}</tbody>` : '';
          return `<table>${head}${body}</table>`;
        }
        case 'thematicBreak':
          return '<hr>';
        case 'html':
          return `<p>${escapeHtml(node.value ?? '')}</p>`;
        case 'footnoteDefinition':
          return `<aside>${blocksHtml(children(node), definitions)}</aside>`;
        case 'definition':
          return '';
        default:
          return children(node).length > 0
            ? blocksHtml(children(node), definitions)
            : node.value
              ? `<p>${escapeHtml(node.value)}</p>`
              : '';
      }
    })
    .join('');
}

/** 生成复制三载荷：plain Markdown / 语义 HTML / note+doc JSON */
export function buildDocCopyPayload(markdown: string): DocCopyPayload {
  const plain = markdown.replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').trim();
  const parsed = parseDoc(plain);
  const refs = extractDocRefs(parsed);
  const html = blocksHtml(children(parsed.tree), parsed.definitions);
  const json = JSON.stringify({ kind: 'doc-selection', version: 1, refs });
  return { plain, html, json, refs };
}

/** 剪贴板事件对象的最小子集（可单测） */
export interface CopyEventLike {
  clipboardData: { setData(type: string, data: string): void } | null;
  preventDefault?(): void;
}

/** 把三 MIME 写入 copy 事件的 clipboardData；clipboardData 缺失时返回 false */
export function fillCopyEvent(event: CopyEventLike, payload: DocCopyPayload): boolean {
  if (!event.clipboardData) return false;
  event.clipboardData.setData('text/plain', payload.plain);
  event.clipboardData.setData('text/html', payload.html);
  event.clipboardData.setData(DOC_COPY_JSON_MIME, payload.json);
  event.preventDefault?.();
  return true;
}

function fallbackCopy(payload: DocCopyPayload): boolean {
  if (typeof document === 'undefined') return false;
  let written = false;
  const onCopy = (e: ClipboardEvent) => {
    if (!e.clipboardData) return;
    written = fillCopyEvent({ clipboardData: e.clipboardData }, payload);
    e.preventDefault();
  };
  document.addEventListener('copy', onCopy, true);
  try {
    const ok = document.execCommand('copy');
    return ok && written;
  } catch {
    return written;
  } finally {
    document.removeEventListener('copy', onCopy, true);
  }
}

/** 写入剪贴板：优先异步 Clipboard API 写三 MIME；不可用/失败退回 copy 事件 + execCommand */
export async function writeDocClipboard(payload: DocCopyPayload): Promise<boolean> {
  const nav = typeof navigator === 'undefined' ? undefined : navigator;
  if (nav?.clipboard?.write && typeof ClipboardItem !== 'undefined') {
    try {
      const item: Record<string, Blob> = {
        'text/plain': new Blob([payload.plain], { type: 'text/plain' }),
        'text/html': new Blob([payload.html], { type: 'text/html' }),
        [DOC_COPY_JSON_MIME]: new Blob([payload.json], { type: DOC_COPY_JSON_MIME }),
      };
      await nav.clipboard.write([new ClipboardItem(item)]);
      return true;
    } catch {
      // 退回 copy 事件
    }
  }
  return fallbackCopy(payload);
}