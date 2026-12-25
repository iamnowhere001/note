/** 选区工具条定位（M88-01 / M88-02）：按当前选区重算并夹在视口内；空选区/代码块/隐藏/滚出视口返回 null。 */
import type { EditorView } from '@milkdown/kit/prose/view';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import type { ToolbarBlock } from '../../../domain/docs/toolbar.ts';

/** 选区浮条文本样式选项（M88-02）：与块命令共用同一份取值，正文与 H1–H5 按当前块回显激活项。 */
export const SELECTION_STYLE_OPTIONS: readonly { value: ToolbarBlock; label: string }[] = [
  { value: 'paragraph', label: DOCS_COPY.docsToolbarParagraph },
  { value: 'h1', label: DOCS_COPY.docsSlashHeading1 },
  { value: 'h2', label: DOCS_COPY.docsSlashHeading2 },
  { value: 'h3', label: DOCS_COPY.docsSlashHeading3 },
  { value: 'h4', label: DOCS_COPY.docsSlashHeading4 },
  { value: 'h5', label: DOCS_COPY.docsSlashHeading5 },
];

/** 浮条半宽估算（含样式下拉与五个格式按钮），用于窄屏夹取不溢出视口 */
export const SELECTION_BAR_HALF = 128;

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