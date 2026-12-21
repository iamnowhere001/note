import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { COPY } from '../design/copy.ts';
import type { TagNode } from '../domain/notes/view.ts';
import type { TagSort, TagSource, TagViewPrefs } from '../domain/tags/tagView.ts';
import type { TagMenuAction } from '../types.ts';
import {
  IconCheck,
  IconCheckCircle,
  IconChevron,
  IconDownload,
  IconEdit,
  IconFilter,
  IconPin,
  IconSort,
  IconTrash,
} from './Icon.tsx';

interface Props {
  node: TagNode;
  prefs: TagViewPrefs;
  onAction: (key: string, action: TagMenuAction) => void;
  onSort: (sort: TagSort) => void;
  onSource: (source: TagSource) => void;
  onMultiSelect: () => void;
  onExport: () => void;
  exportDisabled?: boolean;
}

type SubMenu = 'sort' | 'source';

const MENU_WIDTH = 236;
const MENU_HEIGHT = 372;
const SUB_WIDTH = 208;
const COMPACT_WIDTH = 560;

const SORT_LABELS: Record<TagSort, string> = {
  'created-desc': COPY.tagSortCreatedDesc,
  'created-asc': COPY.tagSortCreatedAsc,
  'updated-desc': COPY.tagSortUpdatedDesc,
  'updated-asc': COPY.tagSortUpdatedAsc,
};

const SOURCE_LABELS: Record<TagSource, string> = {
  all: COPY.tagSourceAll,
  self: COPY.tagSourceSelf,
  children: COPY.tagSourceChildren,
};

const SORT_OPTIONS: readonly TagSort[] = ['created-desc', 'created-asc', 'updated-desc', 'updated-asc'];

/**
 * 标签页面包屑「∨」菜单：置顶 / 编辑标签图标 / 排序方式 / 笔记来源 / 多选笔记 / 导出 / 删除。
 * 子菜单在窄屏展开为内联选项，桌面端浮在右侧；支持方向键与 Esc 逐层关闭。
 */
export function TagPageMenu({ node, prefs, onAction, onSort, onSource, onMultiSelect, onExport, exportDisabled = false }: Props) {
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

  useEffect(() => {
    if (!open || !pos) return;
    wrapRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
  }, [open, pos]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (target && (wrapRef.current?.contains(target) || btnRef.current?.contains(target))) return;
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

  const menuItems = () => [...(wrapRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"], [role="menuitemradio"]') ?? [])];

  const focusFirstInSub = (which: SubMenu) => {
    window.requestAnimationFrame(() => {
      wrapRef.current?.querySelector<HTMLButtonElement>(`[data-submenu="${which}"] [role="menuitemradio"]`)?.focus();
    });
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = menuItems();
    const active = document.activeElement as HTMLButtonElement | null;
    const subHost = active?.closest('[data-submenu]') as HTMLElement | null;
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
    if (e.key === 'ArrowRight' && active) {
      const which = active.dataset.subtrigger as SubMenu | undefined;
      if (which) {
        e.preventDefault();
        setSubTop(active.offsetTop);
        setSub(which);
        focusFirstInSub(which);
      }
      return;
    }
    if (e.key === 'ArrowLeft' && subHost) {
      e.preventDefault();
      const which = subHost.dataset.submenu as SubMenu;
      const trigger = wrapRef.current?.querySelector<HTMLButtonElement>(`[data-subtrigger="${which}"]`);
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

  const hasChildren = node.children.length > 0;
  const sources: readonly TagSource[] = hasChildren ? ['all', 'self', 'children'] : ['all'];

  const item = (
    label: string,
    Icon: typeof IconPin,
    onClick: () => void,
    opts: { danger?: boolean; current?: string } = {},
  ) => (
    <button
      type="button"
      role="menuitem"
      className={`tag-menu-item${opts.danger ? ' is-danger' : ''}`}
      onClick={onClick}
    >
      <Icon size={15} className="tag-menu-icon" />
      <span>{label}</span>
      {opts.current && <span className="tag-menu-cur">{opts.current}</span>}
    </button>
  );

  const subTrigger = (which: SubMenu, label: string, current: string, Icon: typeof IconPin) => (
    <button
      type="button"
      role="menuitem"
      aria-haspopup="menu"
      aria-expanded={sub === which}
      data-subtrigger={which}
      className="tag-menu-item tag-menu-trigger"
      onClick={(e) => toggleSub(which, e.currentTarget)}
      onMouseEnter={(e) => {
        if (compact || sub === which) return;
        setSubTop(e.currentTarget.offsetTop);
        setSub(which);
      }}
    >
      <Icon size={15} className="tag-menu-icon" />
      <span className="tag-menu-labels">
        <span>{label}</span>
        <span className="tag-menu-cur">{current}</span>
      </span>
      <IconChevron size={12} className="tag-menu-chevron" />
    </button>
  );

  const option = (key: string, checked: boolean, label: string, onClick: () => void) => (
    <button
      key={key}
      type="button"
      role="menuitemradio"
      aria-checked={checked}
      className="tag-menu-item"
      onClick={onClick}
    >
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {checked && <IconCheck size={14} className="tag-menu-check" />}
    </button>
  );

  const panel = (which: SubMenu, label: string, children: ReactNode) => {
    if (sub !== which) return null;
    const inline = compact;
    const left = pos
      ? pos.left + MENU_WIDTH + 6 + SUB_WIDTH <= window.innerWidth - 8
        ? pos.left + MENU_WIDTH + 6
        : Math.max(8, pos.left - SUB_WIDTH - 6)
      : 0;
    return (
      <div
        role="menu"
        aria-label={label}
        data-submenu={which}
        className={`tag-menu${inline ? ' tag-menu-sub-inline' : ' tag-page-menu-sub'}`}
        style={inline ? undefined : { left, top: pos ? pos.top + subTop - 6 : 0, width: SUB_WIDTH }}
      >
        {children}
      </div>
    );
  };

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
              {subTrigger('sort', COPY.tagPageSort, SORT_LABELS[prefs.sort], IconSort)}
              {subTrigger('source', COPY.tagPageSource, SOURCE_LABELS[hasChildren ? prefs.source : 'all'], IconFilter)}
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
              {item(COPY.tagPageDelete, IconTrash, () => runAction('delete'), { danger: true })}
            </div>
            {panel(
              'sort',
              COPY.tagPageSort,
              SORT_OPTIONS.map((s) =>
                option(s, prefs.sort === s, SORT_LABELS[s], () => {
                  onSort(s);
                  close(true);
                }),
              ),
            )}
            {panel(
              'source',
              COPY.tagPageSource,
              sources.map((s) =>
                option(s, (hasChildren ? prefs.source : 'all') === s, SOURCE_LABELS[s], () => {
                  onSource(s);
                  close(true);
                }),
              ),
            )}
          </div>,
          document.body,
        )}
    </>
  );
}