/** 块首胶囊几何（M88-03 / M93-01）：顶层块矩形、胶囊定位与六点柄图标。 */
import type { EditorView } from '@milkdown/kit/prose/view';
import type { BlockRect } from '../../../domain/docs/blockAnchor.ts';
import { SvgIcon } from '../../ui/SvgIcon.tsx';

export interface Active {
  index: number;
  x: number;
  y: number;
  /** 当前块浅底高亮矩形（视口坐标，覆盖层绘制，不改 ProseMirror DOM） */
  hl: { left: number; top: number; width: number; height: number };
}

/** 胶囊宽度（类型图标 + 六点柄）与正文左缘之间的留白 */
const HANDLE_W = 54;
const NARROW_W = 34;

export function IconGrip() {
  return (
    <SvgIcon width={14} height={14} fill="currentColor" stroke="none">
      <circle cx="9" cy="6" r="1.5" />
      <circle cx="15" cy="6" r="1.5" />
      <circle cx="9" cy="12" r="1.5" />
      <circle cx="15" cy="12" r="1.5" />
      <circle cx="9" cy="18" r="1.5" />
      <circle cx="15" cy="18" r="1.5" />
    </SvgIcon>
  );
}

export function blockRects(view: EditorView): Array<BlockRect & { left: number; right: number }> {
  const out: Array<BlockRect & { left: number; right: number }> = [];
  for (let i = 0; i < view.dom.children.length; i += 1) {
    const r = view.dom.children[i]!.getBoundingClientRect();
    out.push({ top: r.top, bottom: r.bottom, left: r.left, right: r.right });
  }
  return out;
}

export function activeAt(view: EditorView, index: number): Active | null {
  const el = view.dom.children[index] as HTMLElement | undefined;
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.bottom < 48 || r.top > window.innerHeight - 24) return null;
  const width = window.innerWidth < 768 ? NARROW_W : HANDLE_W;
  const x = Math.max(4, Math.min(r.left - width - 2, window.innerWidth - width - 4));
  const y = Math.max(8, Math.min(r.top + 1, window.innerHeight - 34));
  const hlLeft = Math.max(0, r.left - 8);
  const hlWidth = Math.max(0, Math.min(window.innerWidth - hlLeft - 2, r.width + 16));
  const hl = { left: hlLeft, top: r.top - 3, width: hlWidth, height: r.height + 6 };
  return { index, x, y, hl };
}