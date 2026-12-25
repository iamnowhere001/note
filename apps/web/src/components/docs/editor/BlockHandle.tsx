/** 块首手柄（M88-03）：悬停/聚焦块左侧显示「+」与拖拽柄；「+」上方插入空块并打开与斜杠菜单同源的插入菜单；拖拽或菜单重排/删除块，一步可撤销。 */
import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { EditorView } from '@milkdown/kit/prose/view';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import { SLASH_ITEMS, type SlashKind } from '../../../design/docsSlashItems.ts';
import type { RefPickerKind } from '../../../domain/docs/refPicker.ts';
import { blockIndexAtPos, blockIndexAtY, dropBoundaryAtY, dropLineY } from '../../../domain/docs/blockAnchor.ts';
import { applySlashKind, isPickerKind } from './insertCommands.ts';
import { deleteBlock, insertBlockAbove, moveBlock } from './blockTransactions.ts';
import {
  ACTION_KEYS,
  ACTIONS_MENU_HEIGHT,
  INSERT_MENU_HEIGHT,
  INSERT_MENU_WIDTH,
  IconGrip,
  IconPlus,
  activeAt,
  blockRects,
  placeBlockMenu,
  type ActionKey,
  type Active,
} from './blockHandleGeometry.tsx';
import { BlockActionsMenu, BlockInsertMenu, type ActionsMenuState, type InsertMenuState } from './BlockHandleMenus.tsx';

export interface BlockHandleHandle {
  close(): boolean;
}

interface Props {
  view: EditorView | null;
  onRequestImage?: () => void;
  onRequestPicker?: (kind: RefPickerKind) => void;
  onOverlayChange?: (open: boolean) => void;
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

export const BlockHandle = forwardRef<BlockHandleHandle, Props>(function BlockHandle(
  { view, onRequestImage, onRequestPicker, onOverlayChange },
  ref,
) {
  const [active, setActive] = useState<Active | null>(null);
  const activeRef = useRef<Active | null>(null);
  const [insert, setInsert] = useState<InsertMenuState | null>(null);
  const insertRef = useRef<InsertMenuState | null>(null);
  const [actions, setActions] = useState<ActionsMenuState | null>(null);
  const actionsRef = useRef<ActionsMenuState | null>(null);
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

  const syncOverlay = () => {
    overlayCbRef.current?.(Boolean(insertRef.current || actionsRef.current || dragOpenRef.current));
  };
  const putActive = (next: Active | null) => {
    activeRef.current = next;
    setActive(next);
  };
  const putInsert = (next: InsertMenuState | null) => {
    insertRef.current = next;
    setInsert(next);
    syncOverlay();
  };
  const putActions = (next: ActionsMenuState | null) => {
    actionsRef.current = next;
    setActions(next);
    syncOverlay();
  };
  const putDrag = (next: DragLine | null) => {
    dragOpenRef.current = next !== null;
    setDrag(next);
    syncOverlay();
  };
  const cancelHide = () => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  };
  const scheduleHide = () => {
    cancelHide();
    hideTimerRef.current = window.setTimeout(() => {
      hideTimerRef.current = null;
      if (!insertRef.current && !actionsRef.current && !dragSession.current) putActive(null);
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
    if (insertRef.current) {
      putInsert(null);
      closed = true;
    }
    if (actionsRef.current) {
      putActions(null);
      closed = true;
    }
    if (dragSession.current) {
      cancelDrag();
      closed = true;
    }
    return closed;
  };
  useImperativeHandle(ref, () => ({ close: closeAll }));

  const doPickInsert = (kind: SlashKind) => {
    putInsert(null);
    applySlashKind(kind, {
      requestImage: () => requestImageRef.current?.(),
      requestPicker: (next) => requestPickerRef.current?.(next),
    });
    if (kind !== 'image' && !isPickerKind(kind)) view?.focus();
  };
  const doPickAction = (key: ActionKey) => {
    const act = actionsRef.current;
    if (!act || !view) return;
    const index = act.index;
    putActions(null);
    if (key === 'delete') {
      if (deleteBlock(view, index)) putActive(null);
      return;
    }
    const boundary = key === 'up' ? index - 1 : index + 2;
    const moved = moveBlock(view, index, boundary);
    if (moved !== null) putActive(activeAt(view, moved));
  };
  const commitRef = useRef<() => void>(() => {});
  commitRef.current = () => {
    const ins = insertRef.current;
    if (ins) {
      const item = SLASH_ITEMS[ins.active];
      if (item) doPickInsert(item.kind);
      return;
    }
    const act = actionsRef.current;
    if (act) {
      const key = ACTION_KEYS[act.active];
      if (key) doPickAction(key);
    }
  };

  useEffect(() => {
    if (!view) return;
    const onSelection = () => {
      if (dragSession.current || insertRef.current || actionsRef.current) return;
      if (!view.hasFocus()) return;
      const idx = blockIndexAtPos(view.state.doc, view.state.selection.from);
      if (idx < 0) return;
      cancelHide();
      putActive(activeAt(view, idx));
    };
    const onMove = (e: MouseEvent) => {
      if (dragSession.current || insertRef.current || actionsRef.current) return;
      const t = e.target instanceof Element ? e.target : null;
      if (t?.closest('.docs-block-handle, .docs-block-menu')) {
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
      if (insertRef.current) putInsert(null);
      if (actionsRef.current) putActions(null);
      cancelHide();
      putActive(null);
    };
    const onDown = (e: PointerEvent) => {
      if (!insertRef.current && !actionsRef.current) return;
      const t = e.target instanceof Element ? e.target : null;
      if (t?.closest('.docs-block-menu, .docs-block-handle')) return;
      putInsert(null);
      putActions(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      const ins = insertRef.current;
      const act = actionsRef.current;
      if (!ins && !act) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        const d = e.key === 'ArrowDown' ? 1 : -1;
        if (ins) putInsert({ ...ins, active: (ins.active + d + SLASH_ITEMS.length) % SLASH_ITEMS.length });
        else if (act) putActions({ ...act, active: (act.active + d + ACTION_KEYS.length) % ACTION_KEYS.length });
      } else if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        commitRef.current();
      }
    };
    const onFocus = () => onSelection();
    const onBlur = () => scheduleHide();
    document.addEventListener('mousemove', onMove, { passive: true });
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('selectionchange', onSelection);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('keydown', onKey, true);
    view.dom.addEventListener('focus', onFocus);
    view.dom.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('selectionchange', onSelection);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('keydown', onKey, true);
      view.dom.removeEventListener('focus', onFocus);
      view.dom.removeEventListener('blur', onBlur);
      cancelHide();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  const openActions = (index: number, el: HTMLElement) => {
    const pos = placeBlockMenu(el.getBoundingClientRect(), ACTIONS_MENU_HEIGHT, 168);
    cancelHide();
    putActions({ x: pos.x, y: pos.y, active: 0, index });
  };
  const onAddClick = (el: HTMLButtonElement) => {
    const idx = activeRef.current?.index;
    if (!view || idx === undefined) return;
    const rect = el.getBoundingClientRect();
    if (!insertBlockAbove(view, idx)) return;
    cancelHide();
    putActive(activeAt(view, idx));
    const pos = placeBlockMenu(rect, INSERT_MENU_HEIGHT, INSERT_MENU_WIDTH);
    putInsert({ x: pos.x, y: pos.y, active: 0 });
  };
  const onGripClick = (el: HTMLButtonElement) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    const idx = activeRef.current?.index;
    if (idx !== undefined) openActions(idx, el);
  };
  const onGripDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const idx = activeRef.current?.index;
    if (idx === undefined || !view) return;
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
      openActions(d.from, e.currentTarget);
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

  return (
    <>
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
            type="button"
            className="docs-block-handle-btn"
            aria-label={DOCS_COPY.docsBlockHandleAdd}
            title={DOCS_COPY.docsBlockHandleAdd}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => onAddClick(e.currentTarget)}
          >
            <IconPlus />
          </button>
          <button
            type="button"
            className="docs-block-handle-btn docs-block-handle-grip"
            aria-label={DOCS_COPY.docsBlockHandleDrag}
            title={DOCS_COPY.docsBlockHandleDrag}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => onGripClick(e.currentTarget)}
            onPointerDown={onGripDown}
            onPointerMove={onGripMove}
            onPointerUp={onGripUp}
            onPointerCancel={onGripCancel}
          >
            <IconGrip />
          </button>
        </div>
      ) : null}
      {insert ? (
        <BlockInsertMenu
          menu={insert}
          onHover={(i) => putInsert({ ...insert, active: i })}
          onPick={doPickInsert}
          onKeep={cancelHide}
        />
      ) : null}
      {actions ? (
        <BlockActionsMenu
          menu={actions}
          onHover={(i) => putActions({ ...actions, active: i })}
          onPick={(key) => doPickAction(key as ActionKey)}
          onKeep={cancelHide}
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
