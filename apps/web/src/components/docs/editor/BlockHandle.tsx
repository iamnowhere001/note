/** 块首胶囊（M88-03 / M93-01）：当前块左侧呈现「类型图标 + 六点拖拽柄」单个圆角胶囊，点按打开块菜单时才浅底高亮当前块（悬停不高亮）；点按打开块菜单，拖拽重排（落点线、一步撤销）。 */
import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { EditorView } from '@milkdown/kit/prose/view';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import type { RefPickerKind } from '../../../domain/docs/refPicker.ts';
import { blockIndexAtPos, blockIndexAtY, dropBoundaryAtY, dropLineY } from '../../../domain/docs/blockAnchor.ts';
import { topBlockInfo, type TopBlockDocLike } from '../../../domain/docs/blockKind.ts';
import { moveBlock } from './blockTransactions.ts';
import { IconGrip, activeAt, blockRects, type Active } from './blockHandleGeometry.tsx';
import { BlockTypeGlyph } from './BlockTypeGlyph.tsx';
import { BlockMenu, type BlockMenuHandle } from './BlockMenu.tsx';

export interface BlockHandleHandle {
  close(): boolean;
}

interface Props {
  view: EditorView | null;
  onRequestImage?: () => void;
  onRequestPicker?: (kind: RefPickerKind) => void;
  onExtractCard?: (text: string) => void;
  onOverlayChange?: (open: boolean) => void;
  /** 单块 Markdown 序列化（复制 / 剪切块用） */
  serializeBlock?: (index: number) => string;
}

interface DragLine {
  y: number;
  left: number;
  width: number;
}

interface DragSession {
  from: number;
  startY: number;
  pointerId: number;
  moved: boolean;
  boundary: number;
  el: HTMLButtonElement;
}

const HIDE_DELAY = 160;
const noopSerialize = () => '';

export const BlockHandle = forwardRef<BlockHandleHandle, Props>(function BlockHandle(
  { view, onRequestImage, onRequestPicker, onExtractCard, onOverlayChange, serializeBlock },
  ref,
) {
  const [active, setActive] = useState<Active | null>(null);
  const activeRef = useRef<Active | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuOpenRef = useRef(false);
  const menuRef = useRef<BlockMenuHandle>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const [drag, setDrag] = useState<DragLine | null>(null);
  const dragOpenRef = useRef(false);
  const dragSession = useRef<DragSession | null>(null);
  const suppressClickRef = useRef(false);
  const hideTimerRef = useRef<number | null>(null);
  const requestImageRef = useRef(onRequestImage);
  requestImageRef.current = onRequestImage;
  const requestPickerRef = useRef(onRequestPicker);
  requestPickerRef.current = onRequestPicker;
  const overlayCbRef = useRef(onOverlayChange);
  overlayCbRef.current = onOverlayChange;
  const serializeRef = useRef(serializeBlock ?? noopSerialize);
  serializeRef.current = serializeBlock ?? noopSerialize;

  const syncOverlay = () => {
    overlayCbRef.current?.(menuOpenRef.current || dragOpenRef.current);
  };
  const cancelHide = () => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  };
  const putActive = (next: Active | null) => {
    activeRef.current = next;
    setActive(next);
    if (!next && menuOpenRef.current) {
      menuOpenRef.current = false;
      setMenuOpen(false);
      syncOverlay();
    }
  };
  const onMenuOpenChange = (open: boolean) => {
    menuOpenRef.current = open;
    setMenuOpen(open);
    if (open) cancelHide();
    syncOverlay();
  };
  const putDrag = (next: DragLine | null) => {
    dragOpenRef.current = next !== null;
    setDrag(next);
    syncOverlay();
  };
  const scheduleHide = () => {
    cancelHide();
    hideTimerRef.current = window.setTimeout(() => {
      hideTimerRef.current = null;
      if (!menuOpenRef.current && !dragSession.current) putActive(null);
    }, HIDE_DELAY);
  };
  const cancelDrag = () => {
    const d = dragSession.current;
    if (!d) return;
    dragSession.current = null;
    try {
      d.el.releasePointerCapture(d.pointerId);
    } catch {
      // 指针捕获已释放
    }
    suppressClickRef.current = false;
    putDrag(null);
  };
  const closeAll = (): boolean => {
    let closed = false;
    if (menuRef.current?.isOpen()) {
      menuRef.current.close(false);
      closed = true;
    }
    if (dragSession.current) {
      cancelDrag();
      closed = true;
    }
    if (closed) view?.focus();
    return closed;
  };
  useImperativeHandle(ref, () => ({ close: closeAll }));

  useEffect(() => {
    if (!view) return;
    const onSelection = () => {
      if (dragSession.current || menuOpenRef.current) return;
      if (!view.hasFocus()) return;
      const idx = blockIndexAtPos(view.state.doc, view.state.selection.from);
      if (idx < 0) return;
      cancelHide();
      putActive(activeAt(view, idx));
    };
    const onMove = (e: MouseEvent) => {
      if (dragSession.current || menuOpenRef.current) return;
      const t = e.target instanceof Element ? e.target : null;
      if (t?.closest('.docs-block-handle, .docs-block-menu, .docs-block-menu-wrap')) {
        cancelHide();
        return;
      }
      if (!t || !view.dom.contains(t)) {
        scheduleHide();
        return;
      }
      cancelHide();
      const idx = blockIndexAtY(blockRects(view), e.clientY);
      if (idx !== null) putActive(activeAt(view, idx));
    };
    const onScroll = (e: Event) => {
      const target = e.target;
      if (target !== document && target !== document.documentElement) return;
      if (dragSession.current) cancelDrag();
      if (menuRef.current?.isOpen()) menuRef.current.close(false);
      cancelHide();
      putActive(null);
    };
    const onFocus = () => onSelection();
    const onBlur = () => scheduleHide();
    document.addEventListener('mousemove', onMove, { passive: true });
    document.addEventListener('selectionchange', onSelection);
    window.addEventListener('scroll', onScroll, true);
    view.dom.addEventListener('focus', onFocus);
    view.dom.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('selectionchange', onSelection);
      window.removeEventListener('scroll', onScroll, true);
      view.dom.removeEventListener('focus', onFocus);
      view.dom.removeEventListener('blur', onBlur);
      cancelHide();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  const afterAction = (nextIndex: number | null) => {
    if (!view || nextIndex === null || nextIndex < 0 || nextIndex >= view.state.doc.childCount) {
      putActive(null);
      return;
    }
    putActive(activeAt(view, nextIndex));
  };
  const onCapsuleClick = () => {
    if (suppressClickRef.current) return;
    menuRef.current?.toggle();
  };
  const onGripDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const idx = activeRef.current?.index;
    if (idx === undefined || !view) return;
    if (menuRef.current?.isOpen()) menuRef.current.close(false);
    suppressClickRef.current = true;
    dragSession.current = { from: idx, startY: e.clientY, pointerId: e.pointerId, moved: false, boundary: idx, el: e.currentTarget };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    e.preventDefault();
  };
  const onGripMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = dragSession.current;
    if (!d || !view) return;
    if (!d.moved) {
      if (Math.abs(e.clientY - d.startY) < 4) return;
      d.moved = true;
    }
    e.preventDefault();
    const rects = blockRects(view);
    const boundary = dropBoundaryAtY(rects, e.clientY);
    const y = dropLineY(rects, boundary);
    if (y === null) return;
    const domRect = view.dom.getBoundingClientRect();
    const left = Math.max(0, Math.min(domRect.left, window.innerWidth - 8));
    const width = Math.max(0, Math.min(domRect.width, window.innerWidth - left - 4));
    d.boundary = boundary;
    putDrag({ y, left, width });
  };
  const onGripUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = dragSession.current;
    if (!d) return;
    dragSession.current = null;
    try {
      e.currentTarget.releasePointerCapture(d.pointerId);
    } catch {
      // 指针捕获已释放
    }
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 0);
    if (!d.moved) {
      putDrag(null);
      menuRef.current?.toggle();
      return;
    }
    putDrag(null);
    if (d.boundary !== d.from && d.boundary !== d.from + 1) {
      const moved = moveBlock(view!, d.from, d.boundary);
      putActive(moved === null ? null : activeAt(view!, moved));
    } else {
      view?.focus();
    }
  };
  const onGripCancel = () => {
    cancelDrag();
  };

  const blockKind = view && active ? topBlockInfo(view.state.doc as unknown as TopBlockDocLike, active.index).kind : 'paragraph';

  return (
    <>
      {active && (menuOpen || drag) ? (
        <div
          className="docs-block-active-bg"
          aria-hidden="true"
          style={{ left: active.hl.left, top: active.hl.top, width: active.hl.width, height: active.hl.height }}
        />
      ) : null}
      {active ? (
        <div
          className="docs-block-handle"
          style={{ left: active.x, top: active.y }}
          onMouseEnter={cancelHide}
          onMouseLeave={scheduleHide}
          onFocus={cancelHide}
          onBlur={scheduleHide}
        >
          <button
            ref={btnRef}
            type="button"
            className="docs-block-handle-btn docs-block-handle-capsule docs-block-handle-grip"
            aria-label={DOCS_COPY.docsBlockHandleDrag}
            title={DOCS_COPY.docsBlockHandleDrag}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onMouseDown={(e) => e.preventDefault()}
            onClick={onCapsuleClick}
            onPointerDown={onGripDown}
            onPointerMove={onGripMove}
            onPointerUp={onGripUp}
            onPointerCancel={onGripCancel}
          >
            <span className="docs-block-handle-type">
              <BlockTypeGlyph block={blockKind} size={16} />
            </span>
            <span className="docs-block-handle-dots">
              <IconGrip />
            </span>
          </button>
        </div>
      ) : null}
      {active && view ? (
        <BlockMenu
          ref={menuRef}
          view={view}
          index={active.index}
          triggerRef={btnRef}
          serializeBlock={serializeRef.current}
          onRequestImage={() => requestImageRef.current?.()}
          onRequestPicker={(kind) => requestPickerRef.current?.(kind)}
          onExtractCard={onExtractCard}
          onOpenChange={onMenuOpenChange}
          onAfterAction={afterAction}
        />
      ) : null}
      {drag ? (
        <div
          className="docs-block-drop-line"
          aria-hidden="true"
          style={{ left: drag.left, top: drag.y, width: drag.width }}
        />
      ) : null}
    </>
  );
});