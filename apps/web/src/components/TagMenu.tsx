import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { COPY } from '../design/copy.ts';
import type { TagMenuAction } from '../types.ts';
import type { TagNode } from '../domain/notes/view.ts';
import { IconEdit, IconMore, IconMove, IconPin, IconTrash } from './Icon.tsx';

interface Props {
  node: TagNode;
  onAction: (key: string, action: TagMenuAction) => void;
  /** row：侧栏行尾（悬停/聚焦时与计数同槽互换）；inline：标签页页头常显按钮 */
  variant?: 'row' | 'inline';
}

const MENU_WIDTH = 208;
const MENU_HEIGHT = 210;

/** 标签行尾的「…」菜单：置顶 / 编辑名称图标 / 移动 / 删除；Esc 关闭并归还焦点 */
export function TagMenu({ node, onAction, variant = 'row' }: Props) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    setPos(null);
    if (returnFocus) btnRef.current?.focus();
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    const btn = btnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const left = Math.max(8, Math.min(rect.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - 8));
    let top = rect.bottom + 4;
    if (top + MENU_HEIGHT > window.innerHeight - 8) top = Math.max(8, rect.top - MENU_HEIGHT - 4);
    setPos({ left, top });
  }, [open]);

  useEffect(() => {
    if (!open || !pos) return;
    const first = menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]');
    first?.focus();
  }, [open, pos]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (target && (menuRef.current?.contains(target) || btnRef.current?.contains(target))) return;
      close(false);
    };
    const onDismiss = () => close(false);
    document.addEventListener('pointerdown', onPointer);
    window.addEventListener('resize', onDismiss);
    window.addEventListener('scroll', onDismiss, true);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('resize', onDismiss);
      window.removeEventListener('scroll', onDismiss, true);
    };
  }, [open, close]);

  const onMenuKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
    const idx = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (e.key === 'ArrowDown') {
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
    } else if (e.key === 'Tab') {
      close(false);
    }
  };

  const run = (action: TagMenuAction) => {
    close(action === 'pin');
    if (action !== 'pin') btnRef.current?.focus();
    onAction(node.key, action);
  };

  const item = (action: TagMenuAction, label: string, Icon: typeof IconPin, danger = false) => (
    <button
      type="button"
      role="menuitem"
      className={`tag-menu-item ${danger ? 'is-danger' : ''}`}
      onClick={() => run(action)}
    >
      <Icon size={15} className="tag-menu-icon" />
      <span>{label}</span>
    </button>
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
          else setOpen(true);
        }}
      >
        <IconMore size={variant === 'inline' ? 17 : 15} />
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={`${COPY.tagMore}：${node.name}`}
            className="tag-menu pop-in"
            style={{ left: pos.left, top: pos.top, width: MENU_WIDTH }}
            onKeyDown={onMenuKey}
            onContextMenu={(e) => e.preventDefault()}
          >
            {item('pin', node.pinned ? COPY.tagUnpin : COPY.tagPin, IconPin)}
            {item('edit', COPY.tagEdit, IconEdit)}
            {item('move', COPY.tagMove, IconMove)}
            <div className="tag-menu-sep" role="separator" />
            {item('delete', COPY.tagDelete, IconTrash, true)}
          </div>,
          document.body,
        )}
    </>
  );
}
