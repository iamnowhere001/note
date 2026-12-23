import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { COPY } from '../design/copy.ts';
import type { TagNode } from '../domain/notes/view.ts';
import type { TagSort, TagViewPrefs } from '../domain/tags/tagView.ts';
import type { TagMenuAction } from '../types.ts';
import {
  IconCheck,
  IconCheckCircle,
  IconChevron,
  IconDownload,
  IconEdit,
  IconPin,
  IconSort,
  IconTrash,
} from './Icon.tsx';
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

type SubMenu = 'sort' | 'delete';

const MENU_WIDTH = 236;
const MENU_HEIGHT = 326;
const SUB_WIDTH = 208;
const COMPACT_WIDTH = 560;

const SORT_LABELS: Record<TagSort, string> = {
  'created-desc': COPY.tagSortCreatedDesc,
  'created-asc': COPY.tagSortCreatedAsc,
  'updated-desc': COPY.tagSortUpdatedDesc,
  'updated-asc': COPY.tagSortUpdatedAsc,
};

const SORT_OPTIONS: readonly TagSort[] = ['created-desc', 'created-asc', 'updated-desc', 'updated-asc'];

/**
 * 标签页面包屑「∨」菜单：置顶 / 编辑标签图标 / 排序方式 / 多选笔记 / 导出 / 删除（子菜单：仅删除标签 / 删除标签和笔记）。
 * 子菜单在窄屏展开为内联选项，桌面端浮在右侧；支持方向键与 Esc 逐层关闭。
 */
export function TagPageMenu({ node, prefs, onAction, onSort, onMultiSelect, onExport, exportDisabled = false }: Props) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const [sub, setSub] = useState<SubMenu | null>(null);
  const [subTop, setSubTop] = useState(0);
  const [compact, setCompact] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    setPos(null);
    setSub(null);
    if (returnFocus) btnRef.current?.focus();
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    const btn = btnRef.current;
    if (!btn) return;
    const narrow = window.innerWidth < COMPACT_WIDTH;
    const rect = btn.getBoundingClientRect();
    const width = narrow ? Math.min(MENU_WIDTH, window.innerWidth - 16) : MENU_WIDTH;
    const left = Math.max(8, Math.min(rect.left - 12, window.innerWidth - width - 8));
    let top = rect.bottom + 6;
    if (top + MENU_HEIGHT > window.innerHeight - 8) top = Math.max(8, rect.top - MENU_HEIGHT - 6);
    setCompact(narrow);
    setPos({ left, top });
  }, [open]);

  // 定位坐标含多级子菜单（下方自算），这里复用统一的外部点击收起与首项聚焦
  useMenuPopover({ open, onClose: close, triggerRef: btnRef, menuRef: wrapRef, dismiss: true, keyboard: false });

  const menuItems = () => [...(wrapRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"], [role="menuitemradio"]') ?? [])];

  const focusFirstInSub = (which: SubMenu) => {
    window.requestAnimationFrame(() => {
      wrapRef.current
        ?.querySelector<HTMLButtonElement>(`[data-submenu="${which}"] [role="menuitem"], [data-submenu="${which}"] [role="menuitemradio"]`)
        ?.focus();
    });
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = menuItems();
    const active = document.activeElement as HTMLButtonElement | null;
    const inSub = active?.closest('[data-submenu]') != null;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (sub !== null) {
        const trigger = wrapRef.current?.querySelector<HTMLButtonElement>(`[data-subtrigger="${sub}"]`);
        setSub(null);
        trigger?.focus();
      } else {
        close(true);
      }
      return;
    }
    if (e.key === 'Tab') {
      close(false);
      return;
    }
    if (e.key === 'ArrowRight') {
      const which = active?.dataset.subtrigger as SubMenu | undefined;
      if (which && active) {
        e.preventDefault();
        setSubTop(active.offsetTop);
        setSub(which);
        focusFirstInSub(which);
      }
      return;
    }
    if (e.key === 'ArrowLeft' && inSub && sub !== null) {
      e.preventDefault();
      const trigger = wrapRef.current?.querySelector<HTMLButtonElement>(`[data-subtrigger="${sub}"]`);
      setSub(null);
      trigger?.focus();
      return;
    }
    const idx = active ? items.indexOf(active) : -1;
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

  const toggleSub = (which: SubMenu, el: HTMLButtonElement) => {
    if (sub === which) {
      setSub(null);
      return;
    }
    setSubTop(el.offsetTop);
    setSub(which);
  };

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

  const subLeft = pos
    ? pos.left + MENU_WIDTH + 6 + SUB_WIDTH <= window.innerWidth - 8
      ? pos.left + MENU_WIDTH + 6
      : Math.max(8, pos.left - SUB_WIDTH - 6)
    : 0;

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
            style={{ left: pos.left, top: pos.top, width: Math.min(MENU_WIDTH, window.innerWidth - 16) }}
            onKeyDown={onKeyDown}
            onContextMenu={(e) => e.preventDefault()}
          >
            <div role="menu" aria-label={`${COPY.tagPageMenu}：${node.name}`} className="tag-menu tag-page-menu-main">
              {item(node.pinned ? COPY.tagUnpin : COPY.tagPin, IconPin, () => runAction('pin'))}
              {item(COPY.tagPageEdit, IconEdit, () => runAction('edit'))}
              <button
                type="button"
                role="menuitem"
                aria-haspopup="menu"
                aria-expanded={sub === 'sort'}
                data-subtrigger="sort"
                className="tag-menu-item tag-menu-trigger"
                onClick={(e) => toggleSub('sort', e.currentTarget)}
                onMouseEnter={(e) => {
                  if (compact || sub === 'sort') return;
                  setSubTop(e.currentTarget.offsetTop);
                  setSub('sort');
                }}
              >
                <IconSort size={15} className="tag-menu-icon" />
                <span className="tag-menu-labels">
                  <span>{COPY.tagPageSort}</span>
                  <span className="tag-menu-cur">{SORT_LABELS[prefs.sort]}</span>
                </span>
                <IconChevron size={12} className="tag-menu-chevron" />
              </button>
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
                  else {
                    setSubTop(e.currentTarget.offsetTop);
                    setSub('delete');
                  }
                }}
                onMouseEnter={(e) => {
                  if (compact || sub === 'delete') return;
                  setSubTop(e.currentTarget.offsetTop);
                  setSub('delete');
                }}
              >
                <IconTrash size={15} className="tag-menu-icon" />
                <span>{COPY.tagPageDelete}</span>
                <IconChevron size={12} className="tag-menu-chevron" />
              </button>
            </div>
            {sub === 'sort' && (
              <div
                role="menu"
                aria-label={COPY.tagPageSort}
                data-submenu="sort"
                className={`tag-menu${compact ? ' tag-menu-sub-inline' : ' tag-page-menu-sub'}`}
                style={compact ? undefined : { left: subLeft, top: pos.top + subTop - 6, width: SUB_WIDTH }}
              >
                {SORT_OPTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    role="menuitemradio"
                    aria-checked={prefs.sort === s}
                    className="tag-menu-item"
                    onClick={() => {
                      onSort(s);
                      close(true);
                    }}
                  >
                    <span className="min-w-0 flex-1 truncate">{SORT_LABELS[s]}</span>
                    {prefs.sort === s && <IconCheck size={14} className="tag-menu-check" />}
                  </button>
                ))}
              </div>
            )}
            {sub === 'delete' && (
              <div
                role="menu"
                aria-label={COPY.tagDelete}
                data-submenu="delete"
                className={`tag-menu${compact ? ' tag-menu-sub-inline' : ' tag-page-menu-sub'}`}
                style={compact ? undefined : { left: subLeft, top: pos.top + subTop - 6, width: SUB_WIDTH }}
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
