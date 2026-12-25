/** 选区工具条定位（M88-01）：按当前选区重算并夹在视口内；空选区/代码块/隐藏/滚出视口返回 null。 */
import type { EditorView } from '@milkdown/kit/prose/view';

export interface BarPosition {
  x: number;
  y: number;
}

export interface SelectionRange {
  from: number;
  to: number;
  empty: boolean;
}

export function computeSelectionBar(
  view: EditorView | null | undefined,
  selection: SelectionRange | undefined,
  hide: boolean,
): BarPosition | null {
  if (!view || hide) return null;
  const sel = selection ?? view.state.selection;
  if (sel.empty) return null;
  try {
    const $from = view.state.doc.resolve(sel.from);
    if ($from.parent.type.name === 'code_block') return null;
    const a = view.coordsAtPos(sel.from);
    const b = view.coordsAtPos(sel.to);
    const top = Math.min(a.top, b.top);
    const bottom = Math.max(a.bottom, b.bottom);
    if (bottom < 52 || top > window.innerHeight - 16) return null;
    const x = Math.min(Math.max((a.left + b.right) / 2, 80), window.innerWidth - 80);
    const y = Math.min(Math.max(top, 64), window.innerHeight - 8);
    return { x, y };
  } catch {
    return null;
  }
}