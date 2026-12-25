/** 块类型切换与缩进（M93-01）：块菜单与选区样式下拉共用；列表提升 / 类型转换走 Milkdown 命令，同类型 no-op 防误反解。 */
import type { EditorView } from '@milkdown/kit/prose/view';
import { TextSelection } from '@milkdown/kit/prose/state';
import {
  createCodeBlockCommand,
  liftListItemCommand,
  sinkListItemCommand,
  toggleBlockquoteCommand,
  toggleBulletListCommand,
  toggleOrderedListCommand,
  wrapInBlockquoteCommand,
  wrapInHeadingCommand,
} from '@milkdown/kit/preset/commonmark';
import { toggleTaskListCommand } from '@milkdown/kit/preset/gfm';
import { blockIndexAtPos, blockSpanAt } from '../../../domain/docs/blockAnchor.ts';
import type { ToolbarBlock } from '../../../domain/docs/toolbar.ts';
import { deriveToolbarState } from './toolbarState.ts';

const HEADING_LEVEL: Partial<Record<ToolbarBlock, number>> = { h1: 1, h2: 2, h3: 3, h4: 4, h5: 5 };
const LIST_KINDS = new Set<ToolbarBlock>(['bullet', 'ordered', 'task']);

function hasAncestor(view: EditorView, name: string): boolean {
  const { $from } = view.state.selection;
  for (let d = $from.depth - 1; d >= 1; d -= 1) {
    if ($from.node(d).type.name === name) return true;
  }
  return false;
}

function currentBlock(view: EditorView): ToolbarBlock {
  return deriveToolbarState(view.state).block;
}

function liftOutOfLists(view: EditorView): void {
  for (let i = 0; i < 8 && hasAncestor(view, 'list_item'); i += 1) {
    if (!liftListItemCommand.run()) break;
  }
}

/** 标题 / 代码块先回到正文，再包进列表（list_item 内容模型要求首块为 paragraph） */
function normalizeTextblock(view: EditorView): void {
  const cur = currentBlock(view);
  if (cur === 'h1' || cur === 'h2' || cur === 'h3' || cur === 'h4' || cur === 'h5' || cur === 'code') {
    wrapInHeadingCommand.run(0);
  }
}

function intoList(view: EditorView, kind: ToolbarBlock): void {
  if (hasAncestor(view, 'blockquote')) toggleBlockquoteCommand.run();
  normalizeTextblock(view);
  if (kind === 'bullet') toggleBulletListCommand.run();
  else if (kind === 'ordered') toggleOrderedListCommand.run();
  else {
    // GFM 任务列表不跨列表类型转换：有序先转无序，再给无序项加 checked
    if (currentBlock(view) === 'ordered') toggleBulletListCommand.run();
    toggleTaskListCommand.run();
  }
}

/** 在当前选区上把所在块切换为 kind；已是目标类型返回 false（不调用 toggle 以免反解） */
export function turnSelectionInto(view: EditorView, kind: ToolbarBlock): boolean {
  if (currentBlock(view) === kind) return false;
  if (LIST_KINDS.has(kind)) {
    intoList(view, kind);
    return true;
  }
  liftOutOfLists(view);
  if (kind === 'quote') {
    if (!hasAncestor(view, 'blockquote')) wrapInBlockquoteCommand.run();
    return true;
  }
  if (hasAncestor(view, 'blockquote')) toggleBlockquoteCommand.run();
  if (kind === 'paragraph') wrapInHeadingCommand.run(0);
  else if (kind === 'code') createCodeBlockCommand.run('');
  else {
    const level = HEADING_LEVEL[kind];
    if (level !== undefined) wrapInHeadingCommand.run(level);
  }
  return true;
}

/** 把选区放进目标顶层块（整块文字范围），供块菜单按块切换类型 */
function selectWholeBlock(view: EditorView, index: number): boolean {
  const span = blockSpanAt(view.state.doc, index);
  if (!span) return false;
  const doc = view.state.doc;
  const from = Math.min(span.from + 1, span.to);
  const to = Math.max(from, span.to - 1);
  const sel = TextSelection.between(doc.resolve(from), doc.resolve(to));
  view.dispatch(view.state.tr.setSelection(sel));
  return true;
}

/** 光标落在目标列表的第 itemIndex 项内（不跨项），供缩进 / 反缩进只作用于当前项 */
function placeCursorInItem(view: EditorView, index: number, itemIndex: number): boolean {
  const span = blockSpanAt(view.state.doc, index);
  if (!span) return false;
  const list = view.state.doc.child(index);
  if (itemIndex < 0 || itemIndex >= list.childCount) return false;
  let pos = span.from + 1;
  for (let i = 0; i < itemIndex; i += 1) pos += list.child(i).nodeSize;
  view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(pos + 1), 1)));
  return true;
}

/** 块菜单：把第 index 个顶层块整体转为 kind（一步可撤销） */
export function turnBlockAt(view: EditorView, index: number, kind: ToolbarBlock): boolean {
  if (!selectWholeBlock(view, index)) return false;
  const changed = turnSelectionInto(view, kind);
  if (changed) view.focus();
  return changed;
}

/** 块菜单「缩进」：in 增加缩进 / out 减少缩进；光标已在目标列表项内时作用于该项，否则增加缩进取第二项、减少缩进取首项 */
export function indentBlockAt(view: EditorView, index: number, dir: 'in' | 'out'): boolean {
  const sel = view.state.selection;
  const keepCursor = sel.empty && blockIndexAtPos(view.state.doc, sel.from) === index && hasAncestor(view, 'list_item');
  if (!keepCursor) {
    const list = view.state.doc.child(index);
    const pick = dir === 'in' && list.childCount > 1 ? 1 : 0;
    if (!placeCursorInItem(view, index, pick)) return false;
  }
  if (!hasAncestor(view, 'list_item')) return false;
  const ok = dir === 'in' ? sinkListItemCommand.run() : liftListItemCommand.run();
  if (ok) view.focus();
  return ok;
}