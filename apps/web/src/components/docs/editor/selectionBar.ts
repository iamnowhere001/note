/** 选区工具条定位（M88-01 / M88-02）：按当前选区重算并夹在视口内；空选区/代码块/隐藏/滚出视口返回 null。 */
import type { EditorView } from '@milkdown/kit/prose/view';
import { BLOCK_PALETTE } from '../../../domain/docs/blockPalette.ts';
import type { ToolbarBlock } from '../../../domain/docs/toolbar.ts';

/** 选区浮条文本样式选项（M93-01）：与块菜单共用同一份块类型面板（正文 / H1–H5 / 有序 / 无序 / 任务 / 代码块 / 引用） */
export const SELECTION_STYLE_OPTIONS: readonly { value: ToolbarBlock; label: string }[] = BLOCK_PALETTE.map(
  ({ kind, label }) => ({ value: kind, label }),
);

/** 浮条半宽估算（类型触发 + 下划线 / 链接 / 行内代码 / 颜色 / 清除格式），用于窄屏夹取不溢出视口 */
export const SELECTION_BAR_HALF = 176;

export interface BarPosition {
  x: number;
  y: number;
}

export interface SelectionRange {
  from: number;
  to: number;
  empty: boolean;
}

function isNodeSelectionLike(selection: unknown): boolean {
  return typeof selection === 'object' && selection !== null && 'node' in selection;
}

export function computeSelectionBar(
  view: EditorView | null | undefined,
  selection: SelectionRange | undefined,
  hide: boolean,
  halfWidth = SELECTION_BAR_HALF,
): BarPosition | null {
  if (!view || hide) return null;
  const sel = selection ?? view.state.selection;
  if (sel.empty || isNodeSelectionLike(sel) || isNodeSelectionLike(view.state.selection)) return null;
  try {
    const $from = view.state.doc.resolve(sel.from);
    if ($from.parent.type.name === 'code_block') return null;
    const a = view.coordsAtPos(sel.from);
    const b = view.coordsAtPos(sel.to);
    const top = Math.min(a.top, b.top);
    const bottom = Math.max(a.bottom, b.bottom);
    if (bottom < 52 || top > window.innerHeight - 16) return null;
    const half = Math.min(halfWidth, Math.max(24, window.innerWidth / 2 - 8));
    const x = Math.min(Math.max((a.left + b.right) / 2, half), window.innerWidth - half);
    const y = Math.min(Math.max(top, 64), window.innerHeight - 8);
    return { x, y };
  } catch {
    return null;
  }
}
/** 把编辑器当前选区转成纯文本交给「用大模型看这段」（M104-06）；无选区返回 false 且不回调 */
export function askSelectionFromView(
  view: { state: { selection: { from: number; to: number }; doc: { textBetween: (from: number, to: number, sep: string) => string } } } | null,
  clearBar: () => void,
  onAsk: (text: string) => void,
): boolean {
  if (!view) return false;
  const { from, to } = view.state.selection;
  const text = view.state.doc.textBetween(from, to, '\n').trim();
  if (text.length === 0) return false;
  clearBar();
  onAsk(text);
  return true;
}
