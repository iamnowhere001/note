/** 触屏卡片长按手势（M185-04）：按住 480ms 且位移 ≤10px 触发；之后的一次 click 被吞掉避免误触多选切换 */
import { useRef, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';

const HOLD_MS = 480;
const MOVE_TOLERANCE = 10;
const IGNORE_SELECTOR =
  'button, a, input, textarea, select, [contenteditable="true"], [role="menu"], [role="option"], .annot';

export interface CardLongPressHandlers {
  onPointerDown: (e: ReactPointerEvent<HTMLElement>) => void;
  onPointerMove: (e: ReactPointerEvent<HTMLElement>) => void;
  onPointerUp: () => void;
  onPointerCancel: () => void;
  onPointerLeave: () => void;
  onClickCapture: (e: ReactMouseEvent<HTMLElement>) => void;
}

export function useCardLongPress(enabled: boolean, onLongPress?: () => void): CardLongPressHandlers {
  const timer = useRef<number | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const suppressClick = useRef(false);

  const clear = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    start.current = null;
  };

  return {
    onPointerDown: (e) => {
      if (!enabled || !onLongPress || e.pointerType === 'mouse') return;
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest(IGNORE_SELECTOR)) return;
      clear();
      start.current = { x: e.clientX, y: e.clientY };
      timer.current = window.setTimeout(() => {
        timer.current = null;
        if (!start.current) return;
        suppressClick.current = true;
        onLongPress();
      }, HOLD_MS);
    },
    onPointerMove: (e) => {
      const origin = start.current;
      if (!origin || timer.current === null) return;
      if (Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > MOVE_TOLERANCE) clear();
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onPointerLeave: clear,
    onClickCapture: (e) => {
      if (!suppressClick.current) return;
      suppressClick.current = false;
      e.stopPropagation();
      e.preventDefault();
    },
  };
}
