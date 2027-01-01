/** Android 全屏输入面板（M185-04 / M187-01）：顶部「完成 + 写一条」，头部可下滑收起（草稿由 Composer 保留），下方复用现有 Composer */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { COPY } from '../../design/copy.ts';
import { useBackHandler } from '../../app/useBackHandler.ts';
import { BACK_PRIORITY } from '../../app/backStack.ts';

interface Props {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}

/** 下滑收起阈值：位移 ≥ 96px 或快速下滑（> 0.6 px/ms 且已下滑 > 24px） */
const DISMISS_DISTANCE = 96;
const DISMISS_VELOCITY = 0.6;

export function MobileComposeSheet({ open, onClose, children }: Props) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: number; startY: number; startT: number; dy: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  useBackHandler('compose-sheet', BACK_PRIORITY.sheet, open, onClose);

  // 面板打开时锁页面滚动，避免背后时间线跟着手指晃
  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    root.classList.add('mobile-sheet-open');
    return () => root.classList.remove('mobile-sheet-open');
  }, [open]);

  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if ((e.target as Element | null)?.closest?.('button')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    dragRef.current = { id: e.pointerId, startY: e.clientY, startT: performance.now(), dy: 0 };
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      /* 合成事件（测试）没有真实指针可捕获：仍按坐标位移跟手 */
    }
    setDragging(true);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    drag.dy = Math.max(0, e.clientY - drag.startY);
    sheetRef.current?.style.setProperty('transform', `translateY(${drag.dy}px)`);
  };
  const endDrag = (e: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    sheetRef.current?.style.removeProperty('transform');
    const elapsed = Math.max(1, performance.now() - drag.startT);
    if (drag.dy >= DISMISS_DISTANCE || (drag.dy > 24 && drag.dy / elapsed > DISMISS_VELOCITY)) onClose();
  };

  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div
      ref={sheetRef}
      className={`mobile-sheet${dragging ? ' is-dragging' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={COPY.mobileComposeTitle}
    >
      <header
        className="mobile-sheet-head"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <button type="button" className="mobile-sheet-done" onClick={onClose}>
          {COPY.mobileComposeDone}
        </button>
        <span className="mobile-sheet-title">{COPY.mobileComposeTitle}</span>
        <span className="mobile-sheet-spacer" aria-hidden="true" />
      </header>
      <div className="mobile-sheet-body">{children}</div>
    </div>,
    document.body,
  );
}
