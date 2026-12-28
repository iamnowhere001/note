/** 块级对齐命令（ADR-0063）：对选区覆盖的全部段落 / 标题设置或清除对齐。 */
import { $command } from '@milkdown/kit/utils';
import type { EditorState, Transaction } from '@milkdown/kit/prose/state';
import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { normalizeStoredAlign, type BlockAlign } from '../../../domain/docs/blockAlign.ts';

export interface BlockAlignPayload {
  align: BlockAlign;
}

const ALIGNABLE = new Set(['paragraph', 'heading']);

function collectTargets(state: EditorState): { pos: number; node: ProseNode }[] {
  const { $from, $to } = state.selection;
  const targets: { pos: number; node: ProseNode }[] = [];
  const seen = new Set<number>();
  const add = (pos: number, node: ProseNode): void => {
    if (!ALIGNABLE.has(node.type.name) || seen.has(pos)) return;
    seen.add(pos);
    targets.push({ pos, node });
  };
  if ($from.depth > 0) add($from.before($from.depth), $from.parent);
  if ($to.depth > 0) add($to.before($to.depth), $to.parent);
  if (!state.selection.empty) {
    state.doc.nodesBetween($from.pos, $to.pos, (node, pos) => {
      if (ALIGNABLE.has(node.type.name)) add(pos, node);
      return true;
    });
  }
  return targets;
}

export const setBlockAlignCommand = $command<BlockAlignPayload, 'SetBlockAlign'>(
  'SetBlockAlign',
  () => (payload = { align: 'left' }) => (state: EditorState, dispatch?: (tr: Transaction) => void): boolean => {
    const next = normalizeStoredAlign(payload.align);
    const targets = collectTargets(state);
    if (targets.length === 0) return false;
    const changed = targets.some(({ node }) => normalizeStoredAlign(node.attrs.align) !== next);
    if (!changed) return true;
    if (dispatch) {
      const tr = state.tr;
      for (const { pos, node } of targets) {
        tr.setNodeMarkup(pos, undefined, { ...node.attrs, align: next });
      }
      dispatch(tr);
    }
    return true;
  },
);

/** 选区浮条 / 快捷键动作：执行对齐命令并把焦点还给编辑器 */
export function createBlockAlignActions(focusView: () => void): { onAlign: (align: BlockAlign) => void } {
  return {
    onAlign: (align) => {
      setBlockAlignCommand.run({ align });
      focusView();
    },
  };
}
