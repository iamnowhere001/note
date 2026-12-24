/** 段落聚焦 ProseMirror 装饰（M68-04）：用 node decoration 给当前块之外的顶层块加 docs-dim-block，随重绘自动保留。 */
import { currentBlockIndex, dimmedBlockIndices } from '../../../domain/docs/paragraphFocus.ts';

export interface ParaFocusControl {
  active: boolean;
  scrolling: boolean;
}

/** 最小状态视图（运行时为 ProseMirror EditorState；单测用假对象） */
export interface ParaFocusState {
  doc: { childCount: number; child(index: number): { nodeSize: number } };
  selection: { empty: boolean; $from: { depth: number; index(depth: number): number } };
}

export function dimBlockIndices(state: ParaFocusState, control: ParaFocusControl): { total: number; dim: number[] } {
  const total = state.doc.childCount;
  if (!control.active || control.scrolling || total === 0) return { total, dim: [] };
  const sel = state.selection;
  if (!sel.empty) return { total, dim: [] };
  const childIdx = sel.$from.depth >= 1 ? sel.$from.index(0) : 0;
  const current = currentBlockIndex(total, childIdx);
  return { total, dim: dimmedBlockIndices(total, current, true, false) };
}
