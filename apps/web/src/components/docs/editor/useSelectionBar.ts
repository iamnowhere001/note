/** 选区浮条状态与收起（M90-01 拆出）：按选区重算位置，隐藏时清空；操作浮条/样式菜单或焦点回到正文时不收起。 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { computeSelectionBar, SELECTION_BAR_HALF } from './selectionBar.ts';

/** 编辑器内的浮条与菜单：点在这些区域内不算离开选区 / 链接交互 */
export const SELECTION_CHROME = '.docs-wysiwyg, .docs-selection-toolbar, .docs-link-bubble, .docs-sel-menu, .docs-color-panel';

/** 当前焦点是否仍在正文、选区浮条或样式菜单内（失焦延迟判定用） */
export function focusInSelectionChrome(): boolean {
  const active = document.activeElement;
  return Boolean(active?.closest(SELECTION_CHROME));
}

export interface SelectionBarHandle {
  bar: { x: number; y: number } | null;
  reposition: (
    view: Parameters<typeof computeSelectionBar>[0],
    selection?: Parameters<typeof computeSelectionBar>[1],
  ) => void;
  clear: () => void;
}

export function useSelectionBar(hide: boolean): SelectionBarHandle {
  const [bar, setBar] = useState<{ x: number; y: number } | null>(null);
  const hideRef = useRef(hide);
  hideRef.current = hide;
  const clear = useCallback(() => setBar(null), []);
  const reposition = useCallback<SelectionBarHandle['reposition']>((view, selection) => {
    setBar(computeSelectionBar(view, selection, hideRef.current, SELECTION_BAR_HALF));
  }, []);

  useEffect(() => {
    if (hide) setBar(null);
  }, [hide]);

  // 焦点已离开编辑器时（如操作过选区浮条后），点浮条 / 菜单 / 正文以外区域或焦点移出即收起浮条
  useEffect(() => {
    const onInteractOutside = (e: Event) => {
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest(SELECTION_CHROME)) return;
      setBar(null);
    };
    document.addEventListener('pointerdown', onInteractOutside, true);
    document.addEventListener('focusin', onInteractOutside, true);
    return () => {
      document.removeEventListener('pointerdown', onInteractOutside, true);
      document.removeEventListener('focusin', onInteractOutside, true);
    };
  }, []);

  return { bar, reposition, clear };
}
