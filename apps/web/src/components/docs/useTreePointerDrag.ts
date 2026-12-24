/** 文档树触摸拖拽排序（M73-01）：长按行拾起、上下拖动按落点前/后重排；鼠标仍走原生 HTML5 拖拽。 */
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import type { LocalDoc } from '@note/sync';
import { canMoveDoc, type DropPosition } from '../../domain/docs/tree.ts';

export interface PointerDropTarget {
  id: string;
  position: DropPosition;
}

interface Options {
  containerRef: RefObject<HTMLDivElement | null>;
  docs: readonly LocalDoc[];
  kbId: string;
  /** 行内重命名或删除确认时不拾起 */
  disabled: boolean;
  onDrop: (dragId: string, targetId: string, position: DropPosition) => void;
}

interface Pending {
  pointerId: number;
  docId: string;
  x: number;
  y: number;
  timer: number;
}

interface Drag {
  pointerId: number;
  docId: string;
  x: number;
  y: number;
  el: HTMLElement;
}

const LONG_PRESS_MS = 280;
const CANCEL_MOVE_PX = 8;
const EDGE_SCROLL_PX = 44;
const SCROLL_STEP = 12;
const CLICK_SUPPRESS_MS = 400;

function sameTarget(a: PointerDropTarget | null, b: PointerDropTarget | null): boolean {
  return a?.id === b?.id && a?.position === b?.position;
}

export function useTreePointerDrag({ containerRef, docs, kbId, disabled, onDrop }: Options) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [target, setTarget] = useState<PointerDropTarget | null>(null);
  const targetRef = useRef<PointerDropTarget | null>(null);
  const pendingRef = useRef<Pending | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const suppressClickUntilRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const latest = useRef({ docs, kbId, disabled, onDrop });

  useEffect(() => {
    latest.current = { docs, kbId, disabled, onDrop };
  });

  const cancelPending = useCallback(() => {
    const p = pendingRef.current;
    if (!p) return;
    window.clearTimeout(p.timer);
    pendingRef.current = null;
  }, []);

  const stopAutoScroll = useCallback(() => {
    if (rafRef.current === null) return;
    window.cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
  }, []);

  const clearDrag = useCallback(() => {
    dragRef.current = null;
    targetRef.current = null;
    setDragId(null);
    setTarget(null);
    stopAutoScroll();
  }, [stopAutoScroll]);

  const applyTarget = useCallback((next: PointerDropTarget | null) => {
    if (sameTarget(targetRef.current, next)) return;
    targetRef.current = next;
    setTarget(next);
  }, []);

  /** 触屏落点按行中线分前/后（不做 inside 嵌套），并校验移动合法性 */
  const resolveTarget = useCallback(
    (docId: string, clientX: number, clientY: number): PointerDropTarget | null => {
      const root = containerRef.current;
      if (!root) return null;
      const hit = document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>('[data-doc-row]');
      if (!hit || !root.contains(hit)) return null;
      const overId = hit.dataset.docRow ?? null;
      if (overId === null || overId === docId) return null;
      const { docs: list, kbId: kb } = latest.current;
      const over = list.find((d) => d.id === overId);
      if (!over || !canMoveDoc(list, docId, over.parentId, kb).ok) return null;
      const rect = hit.getBoundingClientRect();
      const ratio = rect.height > 0 ? (clientY - rect.top) / rect.height : 0.5;
      return { id: overId, position: ratio < 0.5 ? 'before' : 'after' };
    },
    [containerRef],
  );

  const startAutoScroll = useCallback(() => {
    stopAutoScroll();
    const tick = () => {
      const drag = dragRef.current;
      if (!drag) return;
      const scrollEl = containerRef.current?.closest<HTMLElement>('.docs-tree-scroll');
      if (scrollEl) {
        const rect = scrollEl.getBoundingClientRect();
        const dy = drag.y < rect.top + EDGE_SCROLL_PX ? -SCROLL_STEP : drag.y > rect.bottom - EDGE_SCROLL_PX ? SCROLL_STEP : 0;
        if (dy !== 0) {
          const before = scrollEl.scrollTop;
          scrollEl.scrollTop = before + dy;
          if (scrollEl.scrollTop !== before) applyTarget(resolveTarget(drag.docId, drag.x, drag.y));
        }
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);
  }, [applyTarget, containerRef, resolveTarget, stopAutoScroll]);

  const onRowPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>, docId: string) => {
      if (e.pointerType === 'mouse' || latest.current.disabled) return;
      if ((e.target as Element | null)?.closest('button, input, a, textarea')) return;
      cancelPending();
      const { pointerId, clientX, clientY } = e;
      const timer = window.setTimeout(() => {
        const p = pendingRef.current;
        if (!p || p.docId !== docId || p.pointerId !== pointerId) return;
        pendingRef.current = null;
        const el = containerRef.current?.querySelector<HTMLElement>(`[data-doc-row="${docId}"]`);
        if (!el) return;
        try {
          el.setPointerCapture(pointerId);
        } catch {
          /* 合成事件无活动指针 */
        }
        dragRef.current = { pointerId, docId, x: p.x, y: p.y, el };
        setDragId(docId);
        startAutoScroll();
      }, LONG_PRESS_MS);
      pendingRef.current = { pointerId, docId, x: clientX, y: clientY, timer };
    },
    [cancelPending, containerRef, startAutoScroll],
  );

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const p = pendingRef.current;
      if (p && p.pointerId === e.pointerId) {
        if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > CANCEL_MOVE_PX) {
          // 先滑动后抬起不算轻点：抑制随后的 click，避免误导航
          suppressClickUntilRef.current = performance.now() + CLICK_SUPPRESS_MS;
          cancelPending();
        }
        return;
      }
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      drag.x = e.clientX;
      drag.y = e.clientY;
      applyTarget(resolveTarget(drag.docId, e.clientX, e.clientY));
    };
    const finish = (e: PointerEvent) => {
      const p = pendingRef.current;
      if (p && p.pointerId === e.pointerId) cancelPending();
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      const drop = e.type === 'pointerup' ? targetRef.current : null;
      try {
        drag.el.releasePointerCapture(e.pointerId);
      } catch {
        /* 已释放 */
      }
      clearDrag();
      if (drop) {
        suppressClickUntilRef.current = performance.now() + CLICK_SUPPRESS_MS;
        latest.current.onDrop(drag.docId, drop.id, drop.position);
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      if (dragRef.current) e.preventDefault();
    };
    const onContextMenu = (e: Event) => {
      if (dragRef.current || pendingRef.current) e.preventDefault();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('contextmenu', onContextMenu);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('contextmenu', onContextMenu);
    };
  }, [applyTarget, cancelPending, clearDrag, resolveTarget]);

  useEffect(
    () => () => {
      const p = pendingRef.current;
      if (p) window.clearTimeout(p.timer);
      pendingRef.current = null;
      stopAutoScroll();
    },
    [stopAutoScroll],
  );

  const shouldSuppressClick = useCallback(() => performance.now() < suppressClickUntilRef.current, []);

  return { dragId, target, onRowPointerDown, shouldSuppressClick };
}
