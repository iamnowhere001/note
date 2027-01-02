/** Android 全屏输入面板（M185-04 / M187-01 / M193-01）：顶部「完成 + 写一条 + 抓条」，头部可下滑收起（草稿由 Composer 保留），下方复用现有 Composer */
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { COPY } from '../../design/copy.ts';
import { useBackHandler } from '../../app/useBackHandler.ts';
import { BACK_PRIORITY } from '../../app/backStack.ts';
import { useDialogA11y } from '../ui/useDialogA11y.ts';

interface Props {
  open: boolean;
  onClose: () => void;
  /** 退场动画结束、面板真正卸载后回调（父级此时刷新坞上草稿摘要） */
  onClosed?: () => void;
  children: ReactNode;
}

/** 下滑收起阈值：位移 ≥ 96px 或快速下滑（> 0.6 px/ms 且已下滑 > 24px） */
const DISMISS_DISTANCE = 96;
const DISMISS_VELOCITY = 0.6;
/** 矮视口阈值（M188-01）：面板实测高度低于此值（横屏 390、或键盘弹起）切紧凑布局，工具条与发送合并一行 */
const COMPACT_HEIGHT = 420;
/** 与 mobile-shell.css 的入场 280ms / 退场 200ms 对齐（入场多留 40ms 余量，避免动画尾帧被回弹打断重播） */
const ENTER_MS = 320;
const EXIT_MS = 200;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

export function MobileComposeSheet({ open, onClose, onClosed, children }: Props) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: number; startY: number; startT: number; dy: number } | null>(null);
  const [mounted, setMounted] = useState(open);
  const [entering, setEntering] = useState(open);
  const [closing, setClosing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [compact, setCompact] = useState(false);
  const prevOpen = useRef(open);
  const enterTimer = useRef<number | null>(null);
  const exitTimer = useRef<number | null>(null);
  const onClosedRef = useRef(onClosed);
  onClosedRef.current = onClosed;
  const restoreFocusRef = useRef(false);

  const clearEnterTimer = () => {
    if (enterTimer.current === null) return;
    window.clearTimeout(enterTimer.current);
    enterTimer.current = null;
  };

  useBackHandler('compose-sheet', BACK_PRIORITY.sheet, open, onClose);

  // 面板挂载期间锁页面滚动并让 #root 让出焦点/点击（面板 portal 挂在 body 下，不随之 inert；退场结束卸载后再解除）
  useEffect(() => {
    if (!mounted) return;
    const root = document.documentElement;
    root.classList.add('mobile-sheet-open');
    const appRoot = document.getElementById('root');
    appRoot?.setAttribute('inert', '');
    return () => {
      root.classList.remove('mobile-sheet-open');
      appRoot?.removeAttribute('inert');
      // 退场完成、面板卸载且 #root 取消 inert 之后，焦点回到触发处（底部输入坞）
      if (restoreFocusRef.current) {
        restoreFocusRef.current = false;
        document.querySelector<HTMLElement>('.mobile-dock')?.focus({ preventScroll: true });
      }
    };
  }, [mounted]);

  // 可访问性：Esc 关闭、Tab 圈定在面板内；焦点先交给 Composer 自动聚焦编辑器，关闭后由上面统一归还输入坞
  useDialogA11y(sheetRef, {
    active: open,
    onEscape: onClose,
    initialFocus: 'none',
    lockScroll: false,
    restoreFocus: false,
  });

  // 进退场状态机：入场动画只播一次（回弹/取消拖动不重播）；关闭时保留 200ms 下滑退场再卸载，减少动态偏好即时卸载
  useLayoutEffect(() => {
    const wasOpen = prevOpen.current;
    prevOpen.current = open;
    if (open) {
      if (exitTimer.current !== null) {
        window.clearTimeout(exitTimer.current);
        exitTimer.current = null;
      }
      setClosing(false);
      if (!wasOpen) {
        setMounted(true);
        setEntering(true);
        clearEnterTimer();
        enterTimer.current = window.setTimeout(() => {
          enterTimer.current = null;
          setEntering(false);
        }, ENTER_MS);
      }
      return;
    }
    if (!wasOpen) return;
    restoreFocusRef.current = true;
    clearEnterTimer();
    setEntering(false);
    if (prefersReducedMotion()) {
      setClosing(false);
      setMounted(false);
      onClosedRef.current?.();
      return;
    }
    setClosing(true);
    exitTimer.current = window.setTimeout(() => {
      exitTimer.current = null;
      setMounted(false);
      setClosing(false);
      onClosedRef.current?.();
    }, EXIT_MS);
  }, [open]);

  // 关闭态清掉拖拽留下的内联位移，让 CSS 从当前位移平滑接到 translateY(100%) 退场
  useLayoutEffect(() => {
    if (closing) sheetRef.current?.style.removeProperty('transform');
  }, [closing]);

  useEffect(
    () => () => {
      clearEnterTimer();
      if (exitTimer.current !== null) window.clearTimeout(exitTimer.current);
    },
    [],
  );

  // 面板高度随键盘（--kb-h）与旋转变化：实测高度低于阈值即切紧凑布局
  useEffect(() => {
    if (!open) return;
    const el = sheetRef.current;
    if (!el) return;
    const measure = () => {
      const height = el.getBoundingClientRect().height;
      if (height > 0) setCompact(height < COMPACT_HEIGHT);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [open, mounted]);

  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (closing || dragRef.current) return;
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
    setEntering(false);
    const elapsed = Math.max(1, performance.now() - drag.startT);
    const dismiss = drag.dy >= DISMISS_DISTANCE || (drag.dy > 24 && drag.dy / elapsed > DISMISS_VELOCITY);
    if (dismiss) {
      // 保留内联位移，由 closing 状态接管退场，避免先跳回原位再下滑
      onClose();
      return;
    }
    sheetRef.current?.style.removeProperty('transform');
  };
  const cancelDrag = (e: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    setEntering(false);
    sheetRef.current?.style.removeProperty('transform');
  };

  if (!mounted || typeof document === 'undefined') return null;
  return createPortal(
    <div
      ref={sheetRef}
      className={`mobile-sheet${entering ? ' is-entering' : ''}${closing ? ' is-closing' : ''}${dragging ? ' is-dragging' : ''}${compact ? ' is-compact' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={COPY.mobileComposeTitle}
      inert={closing || undefined}
    >
      <header
        className="mobile-sheet-head"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={cancelDrag}
      >
        <span className="mobile-sheet-grabber" aria-hidden="true" />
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
