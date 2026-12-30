/** 轻标记富文本与 contentEditable DOM 的双向转换（只用 DOM API 构建节点，不拼 HTML 字符串），以及编辑器内 #标签 的 CSS Highlight 注册。 */
import { parseTags } from '@note/core';
import { COPY } from '../../design/copy.ts';
import {
  docMentionMarkup,
  escapeRichText,
  mentionMarkup,
  parseRich,
  type InlineNode,
  type RichBlock,
  type RichMark,
} from '../../domain/rich/richText.ts';
import { flattenEditorText, type EditorTextToken } from '../../domain/rich/editorTagSpans.ts';

const BLOCK_TAGS = new Set(['DIV', 'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'PRE', 'SECTION', 'ARTICLE']);
const LIST_TAGS = new Set(['UL', 'OL']);

function isElement(node: Node): node is HTMLElement {
  return node.nodeType === 1;
}

/** 生成不可编辑的提及胶囊节点；target='doc' 为文档回链胶囊（不带 @ 前缀） */
export function createMentionNode(doc: Document, id: string, label: string, target?: 'doc'): HTMLElement {
  const span = doc.createElement('span');
  span.className = target === 'doc' ? 'rich-mention rich-mention--doc' : 'rich-mention';
  span.dataset.mentionId = id;
  if (target === 'doc') span.dataset.mentionTarget = 'doc';
  span.setAttribute('contenteditable', 'false');
  span.textContent = target === 'doc' ? label || COPY.docMentionUntitled : label.length > 0 ? `@${label}` : '@';
  return span;
}

function appendInline(parent: Node, nodes: InlineNode[], doc: Document): void {
  for (const node of nodes) {
    if (node.kind === 'text') {
      parent.appendChild(doc.createTextNode(node.text));
    } else if (node.kind === 'mention') {
      parent.appendChild(createMentionNode(doc, node.id, node.label, node.target));
    } else {
      const tag = node.mark === 'bold' ? 'strong' : node.mark === 'underline' ? 'u' : 's';
      const el = doc.createElement(tag);
      appendInline(el, node.children, doc);
      parent.appendChild(el);
    }
  }
}

function buildRichFragment(blocks: RichBlock[], owner: Document): DocumentFragment {
  const frag = owner.createDocumentFragment();
  for (const block of blocks) {
    if (block.kind === 'flow') {
      block.lines.forEach((line, idx) => {
        if (idx > 0) frag.appendChild(owner.createElement('br'));
        appendInline(frag, line, owner);
      });
    } else if (block.kind === 'divider') {
      // 编辑态显示字面 `---`（与参考设计一致），块级元素保证序列化时独占一行
      const divider = owner.createElement('div');
      divider.dataset.divider = 'true';
      divider.textContent = '---';
      frag.appendChild(divider);
    } else {
      const list = owner.createElement(block.ordered ? 'ol' : 'ul');
      if (block.ordered && block.start !== 1) list.setAttribute('start', String(block.start));
      for (const item of block.items) {
        const li = owner.createElement('li');
        appendInline(li, item, owner);
        if (li.childNodes.length === 0) li.appendChild(owner.createElement('br'));
        list.appendChild(li);
      }
      frag.appendChild(list);
    }
  }
  return frag;
}

/** 轻标记文本 → 可直接插入编辑器的节点片段（粘贴富文本时按块插入光标处） */
export function richFragmentFromMarkup(owner: Document, markup: string): DocumentFragment {
  return buildRichFragment(parseRich(markup), owner);
}

/** 用标记文本重建编辑器 DOM */
export function fillEditor(root: HTMLElement, markup: string): void {
  const blocks = parseRich(markup);
  if (blocks.length === 0) root.replaceChildren();
  else root.replaceChildren(buildRichFragment(blocks, root.ownerDocument));
  root.dataset.empty = markup.length === 0 ? 'true' : 'false';
}

function escapeText(data: string): string {
  return escapeRichText(data.replace(/\u00a0/g, ' '));
}

function markFromElement(el: HTMLElement): RichMark | null {
  switch (el.tagName) {
    case 'B':
    case 'STRONG':
      return 'bold';
    case 'U':
    case 'INS':
      return 'underline';
    case 'S':
    case 'STRIKE':
    case 'DEL':
      return 'strike';
    default:
      break;
  }
  const weight = el.style.fontWeight;
  if (weight === 'bold' || weight === 'bolder' || Number(weight) >= 600) return 'bold';
  const deco = `${el.style.textDecoration} ${el.style.textDecorationLine}`;
  if (deco.includes('line-through')) return 'strike';
  if (deco.includes('underline')) return 'underline';
  return null;
}

function delimOf(mark: RichMark): string {
  return mark === 'bold' ? '**' : mark === 'underline' ? '__' : '~~';
}

function wrapMark(el: HTMLElement, inner: string): string {
  if (inner.length === 0) return '';
  const mark = markFromElement(el);
  if (!mark) return inner;
  const delim = delimOf(mark);
  return inner
    .split('\n')
    .map((part) => (part.length > 0 ? `${delim}${part}${delim}` : ''))
    .join('\n');
}

/** 行内节点 → 标记文本（BR 记为换行） */
function inlineNodeString(node: Node): string {
  if (node.nodeType === 3) return escapeText((node as Text).data);
  if (!isElement(node)) return '';
  if (node.dataset.mentionId) {
    const raw = node.textContent ?? '';
    return node.dataset.mentionTarget === 'doc'
      ? docMentionMarkup(node.dataset.mentionId, raw)
      : mentionMarkup(node.dataset.mentionId, raw.replace(/^@/, ''));
  }
  if (node.tagName === 'BR') return '\n';
  const inner = Array.from(node.childNodes).map(inlineNodeString).join('');
  return wrapMark(node, inner);
}

function hasOnlyBr(el: HTMLElement): boolean {
  const kids = Array.from(el.childNodes).filter(
    (n) => !(n.nodeType === 3 && ((n as Text).data === '' || (n as Text).data === '\n')),
  );
  const first = kids[0];
  return kids.length === 1 && first !== undefined && isElement(first) && first.tagName === 'BR';
}

/** 编辑器 DOM → 轻标记文本（兼容浏览器 execCommand 生成的 div/br/ul/ol/b/u/strike 等结构） */
export function serializeEditor(root: HTMLElement): string {
  const lines: string[] = [];
  let cur = '';
  let started = false;
  const pushLine = () => {
    lines.push(cur);
    cur = '';
    started = false;
  };
  const addText = (s: string) => {
    if (s.length === 0) return;
    cur += s;
    started = true;
  };
  const addMultiline = (s: string) => {
    const parts = s.split('\n');
    parts.forEach((part, idx) => {
      if (idx > 0) pushLine();
      addText(part);
    });
  };

  const walkList = (list: HTMLElement): void => {
    const ordered = list.tagName === 'OL';
    let index = ordered ? Number(list.getAttribute('start') ?? '1') || 1 : 1;
    for (const child of Array.from(list.childNodes)) {
      if (!isElement(child)) continue;
      if (LIST_TAGS.has(child.tagName)) {
        walkList(child);
        continue;
      }
      if (child.tagName !== 'LI') {
        const s = inlineNodeString(child);
        if (s.length > 0) lines.push(s);
        continue;
      }
      const marker = ordered ? `${index}. ` : '- ';
      index += 1;
      const nested: HTMLElement[] = [];
      const inlineNodes: Node[] = [];
      for (const c of Array.from(child.childNodes)) {
        if (isElement(c) && LIST_TAGS.has(c.tagName)) nested.push(c);
        else inlineNodes.push(c);
      }
      const text = inlineNodes.map(inlineNodeString).join('');
      const parts = text.split('\n');
      if (parts.length > 1 && parts[parts.length - 1] === '') parts.pop();
      for (const part of parts) lines.push(`${marker}${part}`);
      for (const n of nested) walkList(n);
    }
  };

  const walk = (nodes: Node[]): void => {
    for (const node of nodes) {
      if (node.nodeType === 3) {
        addMultiline(escapeText((node as Text).data));
        continue;
      }
      if (!isElement(node)) continue;
      const tag = node.tagName;
      if (tag === 'HR') {
        if (started) pushLine();
        lines.push('---');
        continue;
      }
      if (LIST_TAGS.has(tag)) {
        if (started) pushLine();
        walkList(node);
        continue;
      }
      if (BLOCK_TAGS.has(tag)) {
        if (started) pushLine();
        if (hasOnlyBr(node) || node.childNodes.length === 0) {
          pushLine();
          continue;
        }
        walk(Array.from(node.childNodes));
        if (started) pushLine();
        continue;
      }
      addMultiline(inlineNodeString(node));
    }
  };

  walk(Array.from(root.childNodes));
  if (started) pushLine();
  return lines.join('\n');
}
/* ---------- 编辑器内 #标签 实时着色（CSS Custom Highlight API；不改 DOM，避免打断光标、IME 与撤销栈） ---------- */

const HIGHLIGHT_NAME = 'rich-tag';
const editorRoots = new Set<HTMLElement>();

interface HighlightRegistryLike {
  set: (name: string, value: unknown) => void;
  delete: (name: string) => void;
}

interface HighlightApi {
  HighlightCtor?: new (...ranges: Range[]) => unknown;
  highlights?: HighlightRegistryLike;
}

function highlightApi(): HighlightApi {
  const g = globalThis as unknown as {
    Highlight?: new (...ranges: Range[]) => unknown;
    CSS?: { highlights?: HighlightRegistryLike };
  };
  return { HighlightCtor: g.Highlight, highlights: g.CSS?.highlights };
}

/** 收集一个编辑器根内所有合法 #标签 对应的文本区间（跳过 @提及 胶囊；块边界与 <br> 记为换行，避免跨行粘连） */
function tagRanges(root: HTMLElement): Range[] {
  const doc = root.ownerDocument;
  const tokens: EditorTextToken<Text>[] = [];
  const breakToken = (): void => {
    tokens.push({ kind: 'break' });
  };
  const walk = (node: Node): void => {
    if (node.nodeType === 3) {
      const text = node as Text;
      if (text.data.length > 0) tokens.push({ kind: 'text', node: text, text: text.data });
      return;
    }
    if (!isElement(node)) return;
    // @提及 胶囊等不可编辑子树整体跳过，但视为一行内容的分隔
    if (node !== root && node.getAttribute('contenteditable') === 'false') {
      breakToken();
      return;
    }
    if (node.tagName === 'BR') {
      breakToken();
      return;
    }
    const block =
      node !== root && (BLOCK_TAGS.has(node.tagName) || LIST_TAGS.has(node.tagName) || node.tagName === 'LI');
    if (block) breakToken();
    for (const child of Array.from(node.childNodes)) walk(child);
    if (block) breakToken();
  };
  for (const child of Array.from(root.childNodes)) walk(child);
  const { flat, segs } = flattenEditorText(tokens);
  if (flat.length === 0) return [];
  const ranges: Range[] = [];
  for (const tag of parseTags(flat)) {
    for (const seg of segs) {
      const start = Math.max(tag.start, seg.start);
      const end = Math.min(tag.end, seg.end);
      if (start >= end) continue;
      const range = doc.createRange();
      range.setStart(seg.node, start - seg.start);
      range.setEnd(seg.node, end - seg.start);
      ranges.push(range);
    }
  }
  return ranges;
}

/** 汇总全部已注册编辑器的标签区间写入 CSS.highlights；环境不支持 Highlight API 时静默跳过 */
export function refreshTagHighlights(): void {
  const { HighlightCtor, highlights } = highlightApi();
  if (!HighlightCtor || !highlights) return;
  const ranges: Range[] = [];
  for (const root of editorRoots) {
    if (!root.isConnected) continue;
    ranges.push(...tagRanges(root));
  }
  if (ranges.length === 0) highlights.delete(HIGHLIGHT_NAME);
  else highlights.set(HIGHLIGHT_NAME, new HighlightCtor(...ranges));
}

export function registerTagHighlights(root: HTMLElement): void {
  editorRoots.add(root);
  refreshTagHighlights();
}

export function unregisterTagHighlights(root: HTMLElement): void {
  editorRoots.delete(root);
  refreshTagHighlights();
}
