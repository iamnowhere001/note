import { useCallback, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { COPY } from '../design/copy.ts';
import type { TagMenuAction } from '../types.ts';
import type { TagNode } from '../domain/notes/view.ts';
import { IconChevron, IconEdit, IconMore, IconMove, IconPin, IconTrash } from './Icon.tsx';
import { useMenuPopover } from './ui/useMenuPopover.ts';

interface Props {
  node: TagNode;
  onAction: (key: string, action: TagMenuAction) => void;
  /** row：侧栏行尾（悬停/聚焦时与计数同槽互换）；inline：标签页页头常显按钮 */
  variant?: 'row' | 'inline';
}

const MENU_WIDTH = 208;
const MENU_HEIGHT = 210;
const SUB_WIDTH = 168;
const COMPACT_WIDTH = 560;

/**
 * 标签行尾的「…」菜单：置顶 / 编辑名称图标 / 移动 / 删除（子菜单：仅删除标签 / 删除标签和笔记）。
 * Esc 关闭并归还焦点；窄屏下删除子菜单内联展开，桌面端向右浮出。
 */
export function TagMenu({ node, onAction, variant = 'row' }: Props) {
  const [open, setOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const [subOpen, setSubOpen] = useState(false);
  const [subPos, setSubPos] = useState<{ left: number; top: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    setSubOpen(false);
    setSubPos(null);
    if (returnFocus) btnRef.current?.focus();
  }, []);

  const { pos } = useMenuPopover({
    open,
    onClose: close,
    triggerRef: btnRef,
    menuRef: wrapRef,
    anchor: { width: MENU_WIDTH, height: MENU_HEIGHT },
    keyboard: false,
  });

  const focusDeleteTrigger = () => {
    wrapRef.current?.querySelector<HTMLButtonElement>('[data-subtrigger="delete"]')?.focus();
  };

  const focusFirstSubItem = () => {
    window.requestAnimationFrame(() => {
      wrapRef.current?.querySelector<HTMLButtonElement>('[data-submenu] [role="menuitem"]')?.focus();
    });
  };

  const openSub = (el: HTMLElement) => {
    if (window.innerWidth < COMPACT_WIDTH) {
      setCompact(true);
      setSubPos(null);
      setSubOpen(true);
      return;
    }
    setCompact(false);
    const rect = el.getBoundingClientRect();
    const menuLeft = pos?.left ?? Math.max(8, rect.right - MENU_WIDTH);
    const left =
      menuLeft + MENU_WIDTH + 6 + SUB_WIDTH <= window.innerWidth - 8
        ? menuLeft + MENU_WIDTH + 6
        : Math.max(8, menuLeft - SUB_WIDTH - 6);
    setSubPos({ left, top: Math.max(8, rect.top - 6) });
    setSubOpen(true);
  };

  const toggleSub = (el: HTMLElement) => {
    if (subOpen) {
      setSubOpen(false);
      setSubPos(null);
      return;
    }
    openSub(el);
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const root = wrapRef.current;
    if (!root) return;
    const items = [...root.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
    const active = document.activeElement as HTMLElement | null;
    const inSub = Boolean(active?.closest('[data-submenu]'));
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (subOpen) {
        setSubOpen(false);
        setSubPos(null);
        focusDeleteTrigger();
      } else {
        close(true);
      }
      return;
    }
    if (e.key === 'Tab') {
      close(false);
      return;
    }
    if (e.key === 'ArrowRight' && active?.dataset.subtrigger === 'delete') {
      e.preventDefault();
      openSub(active);
      focusFirstSubItem();
      return;
    }
    if (e.key === 'ArrowLeft' && inSub) {
      e.preventDefault();
      setSubOpen(false);
      setSubPos(null);
      focusDeleteTrigger();
      return;
    }
    const idx = active ? items.indexOf(active as HTMLButtonElement) : -1;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(idx + 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(idx - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    }
  };

  const run = (action: TagMenuAction) => {
    close(action === 'pin');
    if (action !== 'pin') btnRef.current?.focus();
    onAction(node.key, action);
  };

  const item = (action: TagMenuAction, label: string, Icon?: typeof IconPin, danger = false) => (
    <button
      type="button"
      role="menuitem"
      className={`tag-menu-item ${danger ? 'is-danger' : ''}`}
      onClick={() => run(action)}
    >
      {Icon && <Icon size={15} className="tag-menu-icon" />}
      <span>{label}</span>
    </button>
  );

  const deleteItems = (
    <>
      {item('deleteTag', COPY.tagDeleteRemoveOnly, undefined, true)}
      {item('deleteTagAndNotes', COPY.tagDeleteWithNotes, undefined, true)}
    </>
  );

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={variant === 'inline' ? 'icon-btn tag-head-more' : 'tag-more'}
        aria-label={`${COPY.tagMore}：${node.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        title={variant === 'inline' ? COPY.tagMore : undefined}
        onClick={(e) => {
          e.stopPropagation();
          if (open) close(false);
          else {
            setCompact(window.innerWidth < COMPACT_WIDTH);
            setSubOpen(false);
            setSubPos(null);
            setOpen(true);
          }
        }}
      >
        <IconMore size={variant === 'inline' ? 17 : 15} />
      </button>
      {open &&
        pos &&
        createPortal(
          <div ref={wrapRef} onKeyDown={onKeyDown} onContextMenu={(e) => e.preventDefault()}>
            <div
              role="menu"
              aria-label={`${COPY.tagMore}：${node.name}`}
              className="tag-menu pop-in"
              style={{ left: pos.left, top: pos.top, width: MENU_WIDTH }}
            >
              {item('pin', node.pinned ? COPY.tagUnpin : COPY.tagPin, IconPin)}
              {item('edit', COPY.tagEdit, IconEdit)}
              {item('move', COPY.tagMove, IconMove)}
              <div className="tag-menu-sep" role="separator" />
              <button
                type="button"
                role="menuitem"
                aria-haspopup="menu"
                aria-expanded={subOpen}
                data-subtrigger="delete"
                className="tag-menu-item tag-menu-trigger is-danger"
                onClick={(e) => {
                  e.stopPropagation();
                  if (compact) toggleSub(e.currentTarget);
                  else openSub(e.currentTarget);
                }}
                onMouseEnter={(e) => {
                  if (!compact && !subOpen) openSub(e.currentTarget);
                }}
              >
                <IconTrash size={15} className="tag-menu-icon" />
                <span>{COPY.tagDelete}</span>
                <IconChevron size={12} className="tag-menu-chevron" />
              </button>
              {subOpen && compact && (
                <div role="menu" aria-label={COPY.tagDelete} data-submenu="delete" className="tag-menu tag-menu-sub-inline">
                  {deleteItems}
                </div>
              )}
            </div>
            {subOpen &&
              !compact &&
              subPos && (
                <div
                  role="menu"
                  aria-label={COPY.tagDelete}
                  data-submenu="delete"
                  className="tag-menu tag-menu-submenu pop-in"
                  style={{ left: subPos.left, top: subPos.top, width: SUB_WIDTH }}
                >
                  {deleteItems}
                </div>
              )}
          </div>,
          document.body,
        )}
    </>
  );
}
