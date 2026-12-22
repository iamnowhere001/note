import { useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { COPY } from '../design/copy.ts';
import type { TagMenuAction } from '../types.ts';
import type { TagNode } from '../domain/notes/view.ts';
import { IconEdit, IconMore, IconMove, IconPin, IconTrash } from './Icon.tsx';
import { useMenuPopover } from './ui/useMenuPopover.ts';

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
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) btnRef.current?.focus();
  }, []);

  const { pos, onKeyDown } = useMenuPopover({
    open,
    onClose: close,
    triggerRef: btnRef,
    menuRef,
    anchor: { width: MENU_WIDTH, height: MENU_HEIGHT },
  });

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
            onKeyDown={onKeyDown}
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
