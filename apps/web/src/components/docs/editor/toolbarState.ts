/** 从 ProseMirror EditorState 派生工具条激活态（P0-5 / M71-03）；推导规则本身在 domain/docs/toolbar.ts。 */
import { redoDepth, undoDepth } from '@milkdown/kit/prose/history';
import type { EditorState } from '@milkdown/kit/prose/state';
import { resolveBlockAlign } from '../../../domain/docs/blockAlign.ts';
import { resolveToolbarBlock, resolveToolbarColors, resolveToolbarMarks, type ToolbarState } from '../../../domain/docs/toolbar.ts';

export function deriveToolbarState(state: EditorState): ToolbarState {
  const sel = state.selection;
  const $from = sel.$from;
  const parent = $from.parent;
  const ancestors: string[] = [];
  let task = false;
  for (let d = $from.depth - 1; d >= 1; d--) {
    const node = $from.node(d);
    ancestors.push(node.type.name);
    if (node.type.name === 'list_item' && node.attrs.checked !== null && node.attrs.checked !== undefined) task = true;
  }
  const level = parent.type.name === 'heading' ? Number(parent.attrs.level ?? 1) : undefined;
  const block = resolveToolbarBlock({ current: parent.type.name, level, ancestors, task });
  const marks = sel.empty ? (state.storedMarks ?? $from.marks()) : $from.marks();
  return {
    block,
    align: resolveBlockAlign(parent.attrs.align),
    ...resolveToolbarMarks(marks.map((m) => m.type.name)),
    ...resolveToolbarColors(marks),
    canUndo: undoDepth(state) > 0,
    canRedo: redoDepth(state) > 0,
  };
}