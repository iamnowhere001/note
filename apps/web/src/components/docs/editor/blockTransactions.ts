/** 编辑态块级事务（M88-03）：上方插入空块、单事务移动（一步撤销）与删除块。 */
import type { EditorView } from '@milkdown/kit/prose/view';
import { TextSelection } from '@milkdown/kit/prose/state';
import { closeHistory } from '@milkdown/kit/prose/history';
import { blockSpanAt, planBlockMove } from '../../../domain/docs/blockAnchor.ts';

export function insertBlockAbove(view: EditorView, index: number): boolean {
  const span = blockSpanAt(view.state.doc, index);
  const paragraph = view.state.schema.nodes.paragraph;
  if (!span || !paragraph) return false;
  const tr = view.state.tr.insert(span.from, paragraph.create());
  tr.setSelection(TextSelection.near(tr.doc.resolve(span.from + 1)));
  closeHistory(tr);
  view.dispatch(tr.scrollIntoView());
  view.focus();
  return true;
}

/** 在目标块下方插入空段落并聚焦（M93-01：块菜单「在下方添加」） */
export function insertBlockBelow(view: EditorView, index: number): boolean {
  const span = blockSpanAt(view.state.doc, index);
  const paragraph = view.state.schema.nodes.paragraph;
  if (!span || !paragraph) return false;
  const tr = view.state.tr.insert(span.to, paragraph.create());
  tr.setSelection(TextSelection.near(tr.doc.resolve(span.to + 1)));
  closeHistory(tr);
  view.dispatch(tr.scrollIntoView());
  view.focus();
  return true;
}

export function moveBlock(view: EditorView, from: number, boundary: number): number | null {
  const plan = planBlockMove(view.state.doc, from, boundary);
  if (!plan) return null;
  const node = view.state.doc.child(from);
  const tr = view.state.tr.delete(plan.deleteFrom, plan.deleteTo);
  tr.insert(plan.insertAt, node);
  tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(plan.insertAt + 1, tr.doc.content.size))));
  closeHistory(tr);
  view.dispatch(tr.scrollIntoView());
  view.focus();
  return plan.resultIndex;
}

export function deleteBlock(view: EditorView, index: number): boolean {
  const span = blockSpanAt(view.state.doc, index);
  if (!span) return false;
  const tr = view.state.tr;
  if (view.state.doc.childCount <= 1) {
    const paragraph = view.state.schema.nodes.paragraph;
    if (!paragraph) return false;
    tr.replaceWith(span.from, span.to, paragraph.create());
    tr.setSelection(TextSelection.near(tr.doc.resolve(1)));
  } else {
    tr.delete(span.from, span.to);
    tr.setSelection(TextSelection.near(tr.doc.resolve(Math.max(0, Math.min(span.from, tr.doc.content.size)))));
  }
  closeHistory(tr);
  view.dispatch(tr.scrollIntoView());
  view.focus();
  return true;
}
