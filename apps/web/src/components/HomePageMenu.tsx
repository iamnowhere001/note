import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { COPY } from '../design/copy.ts';
import type { HomeSort } from '../domain/notes/homeViewPrefs.ts';
import { IconCheck, IconCheckCircle, IconChevron, IconDownload, IconSort } from './Icon.tsx';
import { useMenuPopover } from './ui/useMenuPopover.ts';

interface Props {
  sort: HomeSort;
  onSort: (sort: HomeSort) => void;
  onMultiSelect: () => void;
  onExport: () => void;
  exportDisabled?: boolean;
}

const MENU_WIDTH = 236;
const MENU_HEIGHT = 186;
const SUB_WIDTH = 208;
const COMPACT_WIDTH = 560;

export const HOME_SORT_LABELS: Record<HomeSort, string> = {
  'created-desc': COPY.tagSortCreatedDesc,
  'created-asc': COPY.tagSortCreatedAsc,
  'updated-desc': COPY.tagSortUpdatedDesc,
  'updated-asc': COPY.tagSortUpdatedAsc,
};

const SORT_OPTIONS: readonly HomeSort[] = ['created-desc', 'created-asc', 'updated-desc', 'updated-asc'];

/**
 * 「全部笔记」页题尾部「∨」菜单（参考 flomo）：排序方式 / 多选笔记 / 导出。
 * 子菜单在窄屏展开为内联选项，桌面端浮在右侧；支持方向键与 Esc 逐层关闭。
 */
export function HomePageMenu({ sort, onSort, onMultiSelect, onExport, exportDisabled = false }: Props) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const [subOpen, setSubOpen] = useState(false);
  const [subTop, setSubTop] = useState(0);
  const [compact, setCompact] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    setPos(null);
    setSubOpen(false);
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

  useMenuPopover({ open, onClose: close, triggerRef: btnRef, menuRef: wrapRef, dismiss: true, keyboard: false });

  const focusFirstInSub = () => {
    window.requestAnimationFrame(() => {
      wrapRef.current?.querySelector<HTMLButtonElement>('[data-submenu="sort"] [role="menuitemradio"]')?.focus();
    });
  };

  const items = () => [...(wrapRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"], [role="menuitemradio"]') ?? [])];

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const all = items();
    const active = document.activeElement as HTMLButtonElement | null;
    const inSub = active?.closest('[data-submenu]') !== null && active?.closest('[data-submenu]') !== undefined;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (subOpen) {
        wrapRef.current?.querySelector<HTMLButtonElement>('[data-subtrigger="sort"]')?.focus();
        setSubOpen(false);
      } else {
        close(true);
      }
      return;
    }
    if (e.key === 'Tab') {
      close(false);
      return;
    }
    if (e.key === 'ArrowRight' && active?.dataset.subtrigger === 'sort') {
      e.preventDefault();
      setSubTop(active.offsetTop);
      setSubOpen(true);
      focusFirstInSub();
      return;
    }
    if (e.key === 'ArrowLeft' && inSub) {
      e.preventDefault();
      setSubOpen(false);
      wrapRef.current?.querySelector<HTMLButtonElement>('[data-subtrigger="sort"]')?.focus();
      return;
    }
    const idx = active ? all.indexOf(active) : -1;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      all[(idx + 1 + all.length) % all.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      all[(idx - 1 + all.length) % all.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      all[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      all[all.length - 1]?.focus();
    }
  };

  const subLeft = pos
    ? pos.left + MENU_WIDTH + 6 + SUB_WIDTH <= window.innerWidth - 8
      ? pos.left + MENU_WIDTH + 6
      : Math.max(8, pos.left - SUB_WIDTH - 6)
    : 0;

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className="top-crumb-more"
        aria-label={COPY.homePageMenu}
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
            <div role="menu" aria-label={COPY.homePageMenu} className="tag-menu tag-page-menu-main">
              <button
                type="button"
                role="menuitem"
                aria-haspopup="menu"
                aria-expanded={subOpen}
                data-subtrigger="sort"
                className="tag-menu-item tag-menu-trigger"
                onClick={(e) => {
                  if (subOpen) setSubOpen(false);
                  else {
                    setSubTop(e.currentTarget.offsetTop);
                    setSubOpen(true);
                  }
                }}
                onMouseEnter={(e) => {
                  if (compact || subOpen) return;
                  setSubTop(e.currentTarget.offsetTop);
                  setSubOpen(true);
                }}
              >
                <IconSort size={15} className="tag-menu-icon" />
                <span className="tag-menu-labels">
                  <span>{COPY.tagPageSort}</span>
                  <span className="tag-menu-cur">{HOME_SORT_LABELS[sort]}</span>
                </span>
                <IconChevron size={12} className="tag-menu-chevron" />
              </button>
              <button
                type="button"
                role="menuitem"
                className="tag-menu-item"
                onClick={() => {
                  close(true);
                  onMultiSelect();
                }}
              >
                <IconCheckCircle size={15} className="tag-menu-icon" />
                <span>{COPY.tagPageMultiSelect}</span>
              </button>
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
            </div>
            {subOpen && (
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
                    aria-checked={sort === s}
                    className="tag-menu-item"
                    onClick={() => {
                      onSort(s);
                      close(true);
                    }}
                  >
                    <span className="min-w-0 flex-1 truncate">{HOME_SORT_LABELS[s]}</span>
                    {sort === s && <IconCheck size={14} className="tag-menu-check" />}
                  </button>
                ))}
              </div>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}