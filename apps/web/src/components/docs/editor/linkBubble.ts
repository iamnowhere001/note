/** 链接浮条定位（M153-01）：光标落进链接时按链接首行矩形计算浮条坐标，夹在视口内，离屏返回 null。 */
import type { EditorView } from '@milkdown/kit/prose/view';
import { classifyLink, type DocLinkKind } from '../../../domain/docs/markdown.ts';
import { linkSegmentAtPos } from './linkRange.ts';

export interface LinkBubbleInfo {
  x: number;
  y: number;
  href: string;
  kind: DocLinkKind;
  from: number;
  to: number;
}

export interface BubbleRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** 浮条半宽估算（地址省略 + 三个图标按钮），窄屏夹取不溢出视口 */
export const LINK_BUBBLE_HALF = 168;
const TOP_SAFE = 52;
const TOP_MIN = 64;
const BOTTOM_PAD = 16;

export function positionLinkBubble(
  rect: BubbleRect,
  viewport: { width: number; height: number },
  half = LINK_BUBBLE_HALF,
): { x: number; y: number } | null {
  if (rect.bottom < TOP_SAFE || rect.top > viewport.height - BOTTOM_PAD) return null;
  const halfW = Math.min(half, Math.max(24, viewport.width / 2 - 8));
  const x = Math.min(Math.max((rect.left + rect.right) / 2, halfW), viewport.width - halfW);
  const y = Math.min(Math.max(rect.top, TOP_MIN), viewport.height - 8);
  return { x, y };
}

export function computeLinkBubble(view: EditorView | null | undefined, hide: boolean): LinkBubbleInfo | null {
  if (!view || hide) return null;
  const { state } = view;
  if (!state.selection.empty) return null;
  const seg = linkSegmentAtPos(state, state.selection.from);
  if (!seg) return null;
  const info = classifyLink(seg.href);
  if (info.kind === 'invalid') return null;
  try {
    const a = view.coordsAtPos(seg.from);
    const b = view.coordsAtPos(seg.to);
    const sameLine = Math.abs(a.top - b.top) < 1;
    const rect: BubbleRect = {
      left: a.left,
      right: sameLine ? b.right : a.right,
      top: a.top,
      bottom: a.bottom,
    };
    const pos = positionLinkBubble(rect, { width: window.innerWidth, height: window.innerHeight });
    if (!pos) return null;
    return { x: pos.x, y: pos.y, href: seg.href, kind: info.kind, from: seg.from, to: seg.to };
  } catch {
    return null;
  }
}