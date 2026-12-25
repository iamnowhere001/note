import { COPY } from '../../design/copy.ts';
import type { HomeSort } from '../../domain/notes/homeViewPrefs.ts';
import { IconCheckCircle, IconChevron, IconDownload } from '../icons/Icon.tsx';
import { MenuItem, MenuPortal, MenuTrigger, useAnchoredMenu } from '../ui/Menu.tsx';
import { SortMenuSubmenu, SortMenuTrigger } from '../ui/PageSortMenu.tsx';

export { SORT_LABELS as HOME_SORT_LABELS } from '../ui/PageSortMenu.tsx';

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
  const menuWidth = Math.min(MENU_WIDTH, window.innerWidth - 16);
  const { open, toggle, close, triggerRef, menuRef, pos, onKeyDown, sub, subPos, compact, toggleSub, hoverSub } =
    useAnchoredMenu<'sort'>({
      anchor: { width: menuWidth, height: MENU_HEIGHT, align: 'start', offsetX: -12, gap: 6 },
      submenu: { width: SUB_WIDTH, compactWidth: COMPACT_WIDTH },
    });

  return (
    <>
      <MenuTrigger buttonRef={triggerRef} open={open} onClick={toggle} className="top-crumb-more" label={COPY.homePageMenu}>
        <IconChevron size={14} className="top-crumb-chevron" />
      </MenuTrigger>
      <MenuPortal
        open={open}
        pos={pos}
        menuRef={menuRef}
        onKeyDown={onKeyDown}
        ariaLabel={COPY.homePageMenu}
        width={menuWidth}
        panelClassName="tag-menu tag-page-menu-main"
        wrapper={{ className: 'tag-page-menu pop-in', positioned: true }}
        submenu={
          sub === 'sort' ? (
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
          ) : null
        }
      >
        <SortMenuTrigger
          sort={sort}
          expanded={sub === 'sort'}
          onActivate={(el) => toggleSub('sort', el)}
          onHover={(el) => hoverSub('sort', el)}
        />
        <MenuItem
          className="tag-menu-item"
          icon={<IconCheckCircle size={15} className="tag-menu-icon" />}
          onClick={() => {
            close(true);
            onMultiSelect();
          }}
        >
          {COPY.tagPageMultiSelect}
        </MenuItem>
        <MenuItem
          className="tag-menu-item"
          icon={<IconDownload size={15} className="tag-menu-icon" />}
          disabled={exportDisabled}
          onClick={() => {
            close(true);
            onExport();
          }}
        >
          {COPY.tagPageExport}
        </MenuItem>
      </MenuPortal>
    </>
  );
}