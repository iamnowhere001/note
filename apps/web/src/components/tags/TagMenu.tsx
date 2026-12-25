import { COPY } from '../../design/copy.ts';
import type { TagMenuAction } from '../../types.ts';
import type { TagNode } from '../../domain/notes/view.ts';
import { IconEdit, IconMore, IconMove, IconPin, IconTrash } from '../icons/Icon.tsx';
import { MenuItem, MenuPortal, MenuSeparator, MenuSubTrigger, MenuSubmenuPanel, MenuTrigger, useAnchoredMenu } from '../ui/Menu.tsx';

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
 * Esc 关闭并归还焦点；窄屏下删除子菜单内联展开（贴主面板内），桌面端向右浮出。
 */
export function TagMenu({ node, onAction, variant = 'row' }: Props) {
  const { open, toggle, close, triggerRef, menuRef, pos, onKeyDown, sub, subPos, compact, openSub, toggleSub, hoverSub } =
    useAnchoredMenu<'delete'>({
      anchor: { width: MENU_WIDTH, height: MENU_HEIGHT },
      submenu: { width: SUB_WIDTH, compactWidth: COMPACT_WIDTH },
    });
  const label = `${COPY.tagMore}：${node.name}`;

  const run = (action: TagMenuAction) => {
    close(action === 'pin');
    if (action !== 'pin') triggerRef.current?.focus();
    onAction(node.key, action);
  };

  const item = (action: TagMenuAction, text: string, Icon?: typeof IconPin, danger = false) => (
    <MenuItem
      className="tag-menu-item"
      danger={danger}
      icon={Icon ? <Icon size={15} className="tag-menu-icon" /> : undefined}
      onClick={() => run(action)}
    >
      {text}
    </MenuItem>
  );

  const deleteItems = (
    <>
      {item('deleteTag', COPY.tagDeleteRemoveOnly, undefined, true)}
      {item('deleteTagAndNotes', COPY.tagDeleteWithNotes, undefined, true)}
    </>
  );

  return (
    <>
      <MenuTrigger
        buttonRef={triggerRef}
        open={open}
        onClick={toggle}
        className={variant === 'inline' ? 'icon-btn tag-head-more' : 'tag-more'}
        label={label}
        title={variant === 'inline' ? COPY.tagMore : undefined}
      >
        <IconMore size={variant === 'inline' ? 17 : 15} />
      </MenuTrigger>
      <MenuPortal
        open={open}
        pos={pos}
        menuRef={menuRef}
        onKeyDown={onKeyDown}
        ariaLabel={label}
        width={MENU_WIDTH}
        panelClassName="tag-menu pop-in"
        wrapper={{}}
        submenu={
          sub === 'delete' && !compact ? (
            <MenuSubmenuPanel
              id="delete"
              ariaLabel={COPY.tagDelete}
              compact={false}
              pos={subPos}
              width={SUB_WIDTH}
              floatingClassName="tag-menu tag-menu-submenu pop-in"
            >
              {deleteItems}
            </MenuSubmenuPanel>
          ) : null
        }
      >
        {item('pin', node.pinned ? COPY.tagUnpin : COPY.tagPin, IconPin)}
        {item('edit', COPY.tagEdit, IconEdit)}
        {item('move', COPY.tagMove, IconMove)}
        <MenuSeparator />
        <MenuSubTrigger
          id="delete"
          expanded={sub === 'delete'}
          danger
          stopClick
          icon={<IconTrash size={15} className="tag-menu-icon" />}
          onActivate={(el) => {
            if (compact) toggleSub('delete', el);
            else openSub('delete', el);
          }}
          onHover={(el) => hoverSub('delete', el)}
        >
          <span>{COPY.tagDelete}</span>
        </MenuSubTrigger>
        {sub === 'delete' && compact && (
          <MenuSubmenuPanel
            id="delete"
            ariaLabel={COPY.tagDelete}
            compact
            pos={null}
            width={SUB_WIDTH}
            floatingClassName="tag-menu tag-menu-submenu pop-in"
          >
            {deleteItems}
          </MenuSubmenuPanel>
        )}
      </MenuPortal>
    </>
  );
}