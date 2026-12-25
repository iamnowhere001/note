import { useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { COPY } from '../design/copy.ts';
import type { HomeSort } from '../domain/notes/homeViewPrefs.ts';
import { IconCheckCircle, IconChevron, IconDownload } from './Icon.tsx';
import { SortMenuSubmenu, SortMenuTrigger } from './ui/PageSortMenu.tsx';
import { useMenuPopover } from './ui/useMenuPopover.ts';

export { SORT_LABELS as HOME_SORT_LABELS } from './ui/PageSortMenu.tsx';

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

/**
 * 「全部笔记」页题尾部「∨」菜单（参考 flomo）：排序方式 / 多选笔记 / 导出。
 * 子菜单在窄屏展开为内联选项，桌面端浮在右侧；支持方向键与 Esc 逐层关闭。
 */
export function HomePageMenu({ sort, onSort, onMultiSelect, onExport, exportDisabled = false }: Props) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const menuWidth = Math.min(MENU_WIDTH, window.innerWidth - 16);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) btnRef.current?.focus();
  }, []);

  const { pos, onKeyDown, sub, subPos, compact, toggleSub, hoverSub } = useMenuPopover<'sort'>({
    open,
    onClose: close,
    triggerRef: btnRef,
    menuRef: wrapRef,
    anchor: { width: menuWidth, height: MENU_HEIGHT, align: 'start', offsetX: -12, gap: 6 },
    submenu: { width: SUB_WIDTH, compactWidth: COMPACT_WIDTH },
  });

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
            style={{ left: pos.left, top: pos.top, width: menuWidth }}
            onKeyDown={onKeyDown}
            onContextMenu={(e) => e.preventDefault()}
          >
            <div role="menu" aria-label={COPY.homePageMenu} className="tag-menu tag-page-menu-main">
              <SortMenuTrigger
                sort={sort}
                expanded={sub === 'sort'}
                onActivate={(el) => toggleSub('sort', el)}
                onHover={(el) => hoverSub('sort', el)}
              />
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
            {sub === 'sort' && (
              <SortMenuSubmenu
                sort={sort}
                compact={compact}
                pos={subPos}
                width={SUB_WIDTH}
                onSelect={(s) => {
                  onSort(s);
                  close(true);
                }}
              />
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
