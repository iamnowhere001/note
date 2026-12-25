/** 块首手柄几何与常量（M88-03）：顶层块矩形、手柄定位、菜单摆位、图标与动作标签。 */
import type { EditorView } from '@milkdown/kit/prose/view';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import type { BlockRect } from '../../../domain/docs/blockAnchor.ts';
import { placeSlashMenu } from '../../../domain/docs/slashMenu.ts';
import { SvgIcon } from '../../ui/SvgIcon.tsx';

export interface Active {
  index: number;
  x: number;
  y: number;
}

export const ACTION_KEYS = ['up', 'down', 'delete'] as const;
export type ActionKey = (typeof ACTION_KEYS)[number];
export const ACTION_LABEL: Record<ActionKey, string> = {
  up: DOCS_COPY.docsBlockMoveUp,
  down: DOCS_COPY.docsBlockMoveDown,
  delete: DOCS_COPY.docsBlockDelete,
};
export const INSERT_MENU_WIDTH = 188;
export const ACTIONS_MENU_HEIGHT = ACTION_KEYS.length * 32 + 12;
export const INSERT_MENU_HEIGHT = 280;
const HANDLE_W = 46;

export function IconPlus() {
  return (
    <SvgIcon width={14} height={14} strokeWidth={1.8}>
      <path d="M12 5v14M5 12h14" />
    </SvgIcon>
  );
}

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
  const width = window.innerWidth < 768 ? 26 : HANDLE_W;
  const x = Math.max(4, Math.min(r.left - width - 2, window.innerWidth - width - 4));
  const y = Math.max(8, Math.min(r.top + 1, window.innerHeight - 34));
  return { index, x, y };
}

export function placeBlockMenu(anchor: DOMRect, height: number, width: number): { x: number; y: number } {
  return placeSlashMenu(
    { x: anchor.right + 4, top: anchor.top, bottom: anchor.bottom },
    { width, height },
    { width: window.innerWidth, height: window.innerHeight },
  );
}
