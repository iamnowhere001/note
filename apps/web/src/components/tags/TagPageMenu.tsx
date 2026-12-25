import { COPY } from '../../design/copy.ts';
import type { TagNode } from '../../domain/notes/view.ts';
import type { TagSort, TagViewPrefs } from '../../domain/tags/tagView.ts';
import type { TagMenuAction } from '../../types.ts';
import { IconCheckCircle, IconChevron, IconDownload, IconEdit, IconPin, IconTrash } from '../icons/Icon.tsx';
import { MenuItem, MenuPortal, MenuSeparator, MenuSubTrigger, MenuSubmenuPanel, MenuTrigger, useAnchoredMenu } from '../ui/Menu.tsx';
import { SortMenuSubmenu, SortMenuTrigger } from '../ui/PageSortMenu.tsx';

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
  const menuWidth = Math.min(MENU_WIDTH, window.innerWidth - 16);
  const { open, toggle, close, triggerRef, menuRef, pos, onKeyDown, sub, subPos, compact, openSub, toggleSub, hoverSub } =
    useAnchoredMenu<'sort' | 'delete'>({
      anchor: { width: menuWidth, height: MENU_HEIGHT, align: 'start', offsetX: -12, gap: 6 },
      submenu: { width: SUB_WIDTH, compactWidth: COMPACT_WIDTH },
    });
  const label = `${COPY.tagPageMenu}：${node.name}`;

  const runAction = (action: TagMenuAction) => {
    close(action === 'pin');
    if (action !== 'pin') triggerRef.current?.focus();
    onAction(node.key, action);
  };

  return (
    <>
      <MenuTrigger buttonRef={triggerRef} open={open} onClick={toggle} className="top-crumb-more" label={label}>
        <IconChevron size={14} className="top-crumb-chevron" />
      </MenuTrigger>
      <MenuPortal
        open={open}
        pos={pos}
        menuRef={menuRef}
        onKeyDown={onKeyDown}
        ariaLabel={label}
        width={menuWidth}
        panelClassName="tag-menu tag-page-menu-main"
        wrapper={{ className: 'tag-page-menu pop-in', positioned: true }}
        submenu={
          <>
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
              <MenuSubmenuPanel
                id="delete"
                ariaLabel={COPY.tagDelete}
                compact={compact}
                pos={subPos}
                width={SUB_WIDTH}
                floatingClassName="tag-menu tag-page-menu-sub"
              >
                <MenuItem className="tag-menu-item" danger onClick={() => runAction('deleteTag')}>
                  {COPY.tagDeleteRemoveOnly}
                </MenuItem>
                <MenuItem className="tag-menu-item" danger onClick={() => runAction('deleteTagAndNotes')}>
                  {COPY.tagDeleteWithNotes}
                </MenuItem>
              </MenuSubmenuPanel>
            )}
          </>
        }
      >
        <MenuItem
          className="tag-menu-item"
          icon={<IconPin size={15} className="tag-menu-icon" />}
          onClick={() => runAction('pin')}
        >
          {node.pinned ? COPY.tagUnpin : COPY.tagPin}
        </MenuItem>
        <MenuItem
          className="tag-menu-item"
          icon={<IconEdit size={15} className="tag-menu-icon" />}
          onClick={() => runAction('edit')}
        >
          {COPY.tagPageEdit}
        </MenuItem>
        <SortMenuTrigger
          sort={prefs.sort}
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
        <MenuSeparator />
        <MenuSubTrigger
          id="delete"
          expanded={sub === 'delete'}
          danger
          icon={<IconTrash size={15} className="tag-menu-icon" />}
          onActivate={(el) => {
            if (compact) toggleSub('delete', el);
            else openSub('delete', el);
          }}
          onHover={(el) => hoverSub('delete', el)}
        >
          <span>{COPY.tagPageDelete}</span>
        </MenuSubTrigger>
      </MenuPortal>
    </>
  );
}