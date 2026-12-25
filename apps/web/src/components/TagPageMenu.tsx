import { useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { COPY } from '../design/copy.ts';
import type { TagNode } from '../domain/notes/view.ts';
import type { TagSort, TagViewPrefs } from '../domain/tags/tagView.ts';
import type { TagMenuAction } from '../types.ts';
import {
  IconCheckCircle,
  IconChevron,
  IconDownload,
  IconEdit,
  IconPin,
  IconTrash,
} from './Icon.tsx';
import { SortMenuSubmenu, SortMenuTrigger } from './ui/PageSortMenu.tsx';
import { useMenuPopover } from './ui/useMenuPopover.ts';

interface Props {
  node: TagNode;
  prefs: TagViewPrefs;
  onAction: (key: string, action: TagMenuAction) => void;
  onSort: (sort: TagSort) => void;
  onMultiSelect: () => void;
  onExport: () => void;
  exportDisabled?: boolean;
}

const MENU_WIDTH = 236;
const MENU_HEIGHT = 326;
const SUB_WIDTH = 208;
const COMPACT_WIDTH = 560;

/**
 * 标签页面包屑「∨」菜单：置顶 / 编辑标签图标 / 排序方式 / 多选笔记 / 导出 / 删除（子菜单：仅删除标签 / 删除标签和笔记）。
 * 子菜单在窄屏展开为内联选项，桌面端浮在右侧；支持方向键与 Esc 逐层关闭。
 */
export function TagPageMenu({ node, prefs, onAction, onSort, onMultiSelect, onExport, exportDisabled = false }: Props) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const menuWidth = Math.min(MENU_WIDTH, window.innerWidth - 16);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) btnRef.current?.focus();
  }, []);

  const { pos, onKeyDown, sub, subPos, compact, openSub, toggleSub, hoverSub } = useMenuPopover<'sort' | 'delete'>({
    open,
    onClose: close,
    triggerRef: btnRef,
    menuRef: wrapRef,
    anchor: { width: menuWidth, height: MENU_HEIGHT, align: 'start', offsetX: -12, gap: 6 },
    submenu: { width: SUB_WIDTH, compactWidth: COMPACT_WIDTH },
  });

  const runAction = (action: TagMenuAction) => {
    close(action === 'pin');
    if (action !== 'pin') btnRef.current?.focus();
    onAction(node.key, action);
  };

  const item = (
    label: string,
    Icon: typeof IconPin,
    onClick: () => void,
    opts: { danger?: boolean } = {},
  ) => (
    <button
      type="button"
      role="menuitem"
      className={`tag-menu-item${opts.danger ? ' is-danger' : ''}`}
      onClick={onClick}
    >
      <Icon size={15} className="tag-menu-icon" />
      <span>{label}</span>
    </button>
  );

  const action = (label: string, onClick: () => void) => (
    <button type="button" role="menuitem" className="tag-menu-item is-danger" onClick={onClick}>
      <span>{label}</span>
    </button>
  );

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className="top-crumb-more"
        aria-label={`${COPY.tagPageMenu}：${node.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          if (open) close(false);
          else setOpen(true);
        }}
      >
        <IconChevron size={14} className="top-crumb-chevron" />
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={wrapRef}
            className="tag-page-menu pop-in"
            style={{ left: pos.left, top: pos.top, width: menuWidth }}
            onKeyDown={onKeyDown}
            onContextMenu={(e) => e.preventDefault()}
          >
            <div role="menu" aria-label={`${COPY.tagPageMenu}：${node.name}`} className="tag-menu tag-page-menu-main">
              {item(node.pinned ? COPY.tagUnpin : COPY.tagPin, IconPin, () => runAction('pin'))}
              {item(COPY.tagPageEdit, IconEdit, () => runAction('edit'))}
              <SortMenuTrigger
                sort={prefs.sort}
                expanded={sub === 'sort'}
                onActivate={(el) => toggleSub('sort', el)}
                onHover={(el) => hoverSub('sort', el)}
              />
              {item(COPY.tagPageMultiSelect, IconCheckCircle, () => {
                close(true);
                onMultiSelect();
              })}
              <button
                type="button"
                role="menuitem"
                className="tag-menu-item"
                disabled={exportDisabled}
                onClick={() => {
                  close(true);
                  onExport();
                }}
              >
                <IconDownload size={15} className="tag-menu-icon" />
                <span>{COPY.tagPageExport}</span>
              </button>
              <div className="tag-menu-sep" role="separator" />
              <button
                type="button"
                role="menuitem"
                aria-haspopup="menu"
                aria-expanded={sub === 'delete'}
                data-subtrigger="delete"
                className="tag-menu-item tag-menu-trigger is-danger"
                onClick={(e) => {
                  if (compact) toggleSub('delete', e.currentTarget);
                  else openSub('delete', e.currentTarget);
                }}
                onMouseEnter={(e) => hoverSub('delete', e.currentTarget)}
              >
                <IconTrash size={15} className="tag-menu-icon" />
                <span>{COPY.tagPageDelete}</span>
                <IconChevron size={12} className="tag-menu-chevron" />
              </button>
            </div>
            {sub === 'sort' && (
              <SortMenuSubmenu
                sort={prefs.sort}
                compact={compact}
                pos={subPos}
                width={SUB_WIDTH}
                onSelect={(s) => {
                  onSort(s);
                  close(true);
                }}
              />
            )}
            {sub === 'delete' && (
              <div
                role="menu"
                aria-label={COPY.tagDelete}
                data-submenu="delete"
                className={`tag-menu${compact ? ' tag-menu-sub-inline' : ' tag-page-menu-sub'}`}
                style={compact ? undefined : subPos ? { left: subPos.left, top: subPos.top, width: SUB_WIDTH } : undefined}
              >
                {action(COPY.tagDeleteRemoveOnly, () => runAction('deleteTag'))}
                {action(COPY.tagDeleteWithNotes, () => runAction('deleteTagAndNotes'))}
              </div>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
