/** contentEditable 的光标/选区工具与格式命令封装（仅浏览器端调用，不涉及 React）。 */

export interface CaretContext {
  node: Text;
  offset: number;
}

export type FormatCommand = 'bold' | 'underline' | 'strike' | 'bullet' | 'ordered';

export interface FormatState {
  bold: boolean;
  underline: boolean;
  strike: boolean;
  bullet: boolean;
  ordered: boolean;
}

export const INITIAL_FORMAT_STATE: FormatState = {
  bold: false,
  underline: false,
  strike: false,
  bullet: false,
  ordered: false,
};

const EXEC_MAP: Record<FormatCommand, string> = {
  bold: 'bold',
  underline: 'underline',
  strike: 'strikeThrough',
  bullet: 'insertUnorderedList',
  ordered: 'insertOrderedList',
};

export function sameFormatState(a: FormatState, b: FormatState): boolean {
  return a.bold === b.bold && a.underline === b.underline && a.strike === b.strike && a.bullet === b.bullet && a.ordered === b.ordered;
}

/** 折叠光标若位于文本节点内，返回该文本节点与偏移（用于识别当前输入中的 `#标签` / `@提及`） */
export function getCaretContext(root: HTMLElement): CaretContext | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !sel.isCollapsed) return null;
  const node = sel.anchorNode;
  if (!node || node.nodeType !== 3 || !root.contains(node)) return null;
  return { node: node as Text, offset: sel.anchorOffset };
}

/** 选区是否完全落在编辑器内 */
export function selectionInside(root: HTMLElement): Range | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  return root.contains(range.commonAncestorContainer) ? range : null;
}

export function placeCaret(node: Node, offset: number, root: HTMLElement, focus = true): void {
  if (focus) root.focus();
  const sel = window.getSelection();
  if (!sel) return;
  const range = root.ownerDocument.createRange();
  if (node.nodeType === 3) range.setStart(node, Math.min(offset, (node as Text).data.length));
  else range.setStartAfter(node);
  range.collapse(true);
  sel.removeAllRanges();
  sel.addRange(range);
}

/** 用一组节点替换文本节点内的 [start, end) 区间 */
export function replaceTextRange(node: Text, start: number, end: number, insert: Node[]): void {
  const range = node.ownerDocument.createRange();
  const len = node.data.length;
  range.setStart(node, Math.max(0, Math.min(start, len)));
  range.setEnd(node, Math.max(0, Math.min(end, len)));
  range.deleteContents();
  const frag = node.ownerDocument.createDocumentFragment();
  for (const n of insert) frag.appendChild(n);
  range.insertNode(frag);
}

/** 在光标处插入节点（选区不在编辑器内时插到末尾）；返回最后插入的节点
 *  spaceBefore：若光标前紧邻非空白则先补一个空格（`#` 按钮沿用旧手感） */
export function insertNodesAtCaret(
  root: HTMLElement,
  nodes: Node[],
  opts: { spaceBefore?: boolean } = {},
): Node | null {
  const doc = root.ownerDocument;
  root.focus();
  const sel = window.getSelection();
  let range: Range | null = null;
  if (sel && sel.rangeCount > 0) {
    const r = sel.getRangeAt(0);
    if (root.contains(r.commonAncestorContainer)) range = r.cloneRange();
  }
  if (!range) {
    range = doc.createRange();
    range.selectNodeContents(root);
    range.collapse(false);
  }
  let beforeText = '';
  if (opts.spaceBefore) {
    const probe = doc.createRange();
    probe.selectNodeContents(root);
    try {
      probe.setEnd(range.startContainer, range.startOffset);
      beforeText = probe.toString();
    } catch {
      beforeText = '';
    }
  }
  range.deleteContents();
  const insert: Node[] = [];
  if (opts.spaceBefore && beforeText.length > 0 && !/\s$/.test(beforeText)) insert.push(doc.createTextNode(' '));
  insert.push(...nodes);
  if (insert.length === 0) return null;
  const frag = doc.createDocumentFragment();
  for (const n of insert) frag.appendChild(n);
  range.insertNode(frag);
  const last = insert[insert.length - 1] ?? null;
  if (sel && last) {
    const caret = doc.createRange();
    if (last.nodeType === 3) caret.setStart(last, (last as Text).data.length);
    else caret.setStartAfter(last);
    caret.collapse(true);
    sel.removeAllRanges();
    sel.addRange(caret);
  }
  return last;
}

/** 纯文本（可含换行）转成可插入的节点序列：换行用 `<br>` 表示 */
export function plainTextNodes(text: string): Node[] {
  const doc = document;
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const nodes: Node[] = [];
  lines.forEach((line, idx) => {
    if (idx > 0) nodes.push(doc.createElement('br'));
    nodes.push(doc.createTextNode(line));
  });
  return nodes;
}

/** 选区在「所有文本拼接后的扁平字符偏移」中的位置（与节点结构无关） */
export interface FlatSelection {
  start: number;
  end: number;
  collapsed: boolean;
}

function flatOffset(root: HTMLElement, node: Node, offset: number): number | null {
  const range = root.ownerDocument.createRange();
  range.selectNodeContents(root);
  try {
    range.setEnd(node, offset);
  } catch {
    return null;
  }
  return range.toString().length;
}

/** 记录当前选区相对编辑器文本的字符偏移；不在编辑器内或无法计算时返回 null */
export function captureFlatSelection(root: HTMLElement): FlatSelection | null {
  const range = selectionInside(root);
  if (!range) return null;
  const start = flatOffset(root, range.startContainer, range.startOffset);
  const end = flatOffset(root, range.endContainer, range.endOffset);
  if (start === null || end === null) return null;
  return { start: Math.min(start, end), end: Math.max(start, end), collapsed: range.collapsed };
}

function findFlatPosition(root: HTMLElement, target: number): { node: Node; offset: number } | null {
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let acc = 0;
  let last: Text | null = null;
  let node = walker.nextNode();
  while (node) {
    const text = node as Text;
    const len = text.data.length;
    if (target <= acc + len) {
      const parent = text.parentElement;
      const host = parent?.closest<HTMLElement>('[contenteditable="false"]');
      if (host && host.parentNode) {
        const index = Array.prototype.indexOf.call(host.parentNode.childNodes, host);
        return { node: host.parentNode, offset: index + 1 };
      }
      return { node: text, offset: Math.max(0, target - acc) };
    }
    acc += len;
    last = text;
    node = walker.nextNode();
  }
  if (last) return { node: last, offset: last.data.length };
  return null;
}

/** 把选区还原到扁平字符偏移处（execCommand 重建文本节点后保住光标与选区） */
export function restoreFlatSelection(root: HTMLElement, saved: FlatSelection): void {
  const sel = window.getSelection();
  if (!sel) return;
  const start = findFlatPosition(root, saved.start);
  if (!start) return;
  const range = root.ownerDocument.createRange();
  if (saved.collapsed) {
    range.setStart(start.node, start.offset);
    range.collapse(true);
  } else {
    const end = findFlatPosition(root, saved.end);
    if (!end) return;
    range.setStart(start.node, start.offset);
    range.setEnd(end.node, end.offset);
  }
  sel.removeAllRanges();
  sel.addRange(range);
}

export function execFormat(root: HTMLElement, cmd: FormatCommand): void {
  root.focus();
  const doc = root.ownerDocument;
  const saved = captureFlatSelection(root);
  try {
    doc.execCommand('styleWithCSS', false, 'false');
    doc.execCommand(EXEC_MAP[cmd], false);
  } catch {
    // 极老浏览器不支持 execCommand 时静默忽略
  }
  if (saved) restoreFlatSelection(root, saved);
}

export function readFormatState(): FormatState {
  const q = (cmd: string): boolean => {
    try {
      return document.queryCommandState(cmd);
    } catch {
      return false;
    }
  };
  return {
    bold: q('bold'),
    underline: q('underline'),
    strike: q('strikeThrough'),
    bullet: q('insertUnorderedList'),
    ordered: q('insertOrderedList'),
  };
}