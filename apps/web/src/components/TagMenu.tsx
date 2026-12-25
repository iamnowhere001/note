import { useCallback, useRef, useState } from 'react';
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
  const btnRef = useRef<HTMLButtonElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) btnRef.current?.focus();
  }, []);

  const { pos, onKeyDown, sub, subPos, compact, openSub, toggleSub, hoverSub } = useMenuPopover<'delete'>({
    open,
    onClose: close,
    triggerRef: btnRef,
    menuRef: wrapRef,
    anchor: { width: MENU_WIDTH, height: MENU_HEIGHT },
    submenu: { width: SUB_WIDTH, compactWidth: COMPACT_WIDTH },
  });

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
          else setOpen(true);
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
                aria-expanded={sub === 'delete'}
                data-subtrigger="delete"
                className="tag-menu-item tag-menu-trigger is-danger"
                onClick={(e) => {
                  e.stopPropagation();
                  if (compact) toggleSub('delete', e.currentTarget);
                  else openSub('delete', e.currentTarget);
                }}
                onMouseEnter={(e) => hoverSub('delete', e.currentTarget)}
              >
                <IconTrash size={15} className="tag-menu-icon" />
                <span>{COPY.tagDelete}</span>
                <IconChevron size={12} className="tag-menu-chevron" />
              </button>
              {sub === 'delete' && compact && (
                <div role="menu" aria-label={COPY.tagDelete} data-submenu="delete" className="tag-menu tag-menu-sub-inline">
                  {deleteItems}
                </div>
              )}
            </div>
            {sub === 'delete' && !compact && subPos && (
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
