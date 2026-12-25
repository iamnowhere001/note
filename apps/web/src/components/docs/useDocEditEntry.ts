/** 阅读态点击进编辑（M88-06）：记录 pointerdown 位置判断拖选与忽略元素，命中后回传点击坐标。 */
import { useRef, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { EDIT_ENTRY_IGNORE_SELECTOR, shouldEnterEditOnClick } from '../../domain/docs/editEntry.ts';

export interface EntryHandlers {
  onPointerDown: (e: ReactPointerEvent<HTMLElement>) => void;
  onClick: (e: ReactMouseEvent<HTMLElement>) => void;
}

export function useDocEditEntry(onEnter: (point: { x: number; y: number }) => void): EntryHandlers {
  const downRef = useRef<{ x: number; y: number; hasSelection: boolean } | null>(null);
  return {
    onPointerDown: (e) => {
      if (e.button !== 0) {
        downRef.current = null;
        return;
      }
      const sel = window.getSelection();
      downRef.current = { x: e.clientX, y: e.clientY, hasSelection: Boolean(sel && !sel.isCollapsed) };
    },
    onClick: (e) => {
      const down = downRef.current;
      downRef.current = null;
      if (e.defaultPrevented) return;
      const target = e.target instanceof Element ? e.target : null;
      const moved = down ? Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4 : false;
      const matchesIgnored = target ? Boolean(target.closest(EDIT_ENTRY_IGNORE_SELECTOR)) : false;
      if (
        shouldEnterEditOnClick({
          editing: false,
          button: e.button,
          moved,
          matchesIgnored,
          hasSelection: down?.hasSelection ?? false,
        })
      ) {
        onEnter({ x: e.clientX, y: e.clientY });
      }
    },
  };
}
