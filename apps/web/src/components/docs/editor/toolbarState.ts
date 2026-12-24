/** 从 ProseMirror EditorState 派生工具条激活态（P0-5）；推导规则本身在 domain/docs/toolbar.ts。 */
import type { EditorState } from '@milkdown/kit/prose/state';
import { resolveToolbarBlock, resolveToolbarMarks, type ToolbarState } from '../../../domain/docs/toolbar.ts';

export function deriveToolbarState(state: EditorState): ToolbarState {
  const sel = state.selection;
  const $from = sel.$from;
  const parent = $from.parent;
  const ancestors: string[] = [];
  for (let d = $from.depth - 1; d >= 1; d--) ancestors.push($from.node(d).type.name);
  const level = parent.type.name === 'heading' ? Number(parent.attrs.level ?? 1) : undefined;
  const block = resolveToolbarBlock({ current: parent.type.name, level, ancestors });
  const marks = sel.empty ? (state.storedMarks ?? $from.marks()) : $from.marks();
  return { block, ...resolveToolbarMarks(marks.map((m) => m.type.name)) };
}