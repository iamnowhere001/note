import { COPY } from '../../design/copy.ts';
import type { SavedSearch } from '../../domain/search/savedSearches.ts';
import { IconEdit, IconMore, IconTrash } from '../icons/Icon.tsx';
import { MenuItem, MenuPortal, MenuSeparator, MenuTrigger, useAnchoredMenu } from '../ui/Menu.tsx';

export type TopicMenuAction = 'rename' | 'delete';

interface Props {
  topic: SavedSearch;
  onAction: (id: string, action: TopicMenuAction) => void;
}

const MENU_WIDTH = 176;
const MENU_HEIGHT = 108;

/** 侧栏主题行尾的「…」菜单：重命名 / 删除主题；Esc 关闭并归还焦点 */
export function TopicMenu({ topic, onAction }: Props) {
  const { open, toggle, close, triggerRef, menuRef, pos, onKeyDown } = useAnchoredMenu({
    anchor: { width: MENU_WIDTH, height: MENU_HEIGHT },
  });
  const label = `${COPY.topicMore}：${topic.name}`;

  const run = (action: TopicMenuAction) => {
    close(false);
    onAction(topic.id, action);
  };

  return (
    <>
      <MenuTrigger buttonRef={triggerRef} open={open} onClick={toggle} className="tag-more" label={label}>
        <IconMore size={15} />
      </MenuTrigger>
      <MenuPortal
        open={open}
        pos={pos}
        menuRef={menuRef}
        onKeyDown={onKeyDown}
        ariaLabel={label}
        width={MENU_WIDTH}
        panelClassName="tag-menu pop-in"
      >
        <MenuItem
          className="tag-menu-item"
          icon={<IconEdit size={15} className="tag-menu-icon" />}
          onClick={() => run('rename')}
        >
          {COPY.topicRename}
        </MenuItem>
        <MenuSeparator />
        <MenuItem
          className="tag-menu-item"
          danger
          icon={<IconTrash size={15} className="tag-menu-icon" />}
          onClick={() => run('delete')}
        >
          {COPY.topicDelete}
        </MenuItem>
      </MenuPortal>
    </>
  );
}