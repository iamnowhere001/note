import { useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { COPY } from '../design/copy.ts';
import type { SavedSearch } from '../domain/search/savedSearches.ts';
import { IconEdit, IconMore, IconTrash } from './Icon.tsx';
import { useMenuPopover } from './ui/useMenuPopover.ts';

export type TopicMenuAction = 'rename' | 'delete';

interface Props {
  topic: SavedSearch;
  onAction: (id: string, action: TopicMenuAction) => void;
}

const MENU_WIDTH = 176;
const MENU_HEIGHT = 108;

/** 侧栏主题行尾的「…」菜单：重命名 / 删除主题；Esc 关闭并归还焦点 */
export function TopicMenu({ topic, onAction }: Props) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) btnRef.current?.focus();
  }, []);

  const { pos, onKeyDown } = useMenuPopover({
    open,
    onClose: close,
    triggerRef: btnRef,
    menuRef,
    anchor: { width: MENU_WIDTH, height: MENU_HEIGHT },
  });

  const run = (action: TopicMenuAction) => {
    close(false);
    onAction(topic.id, action);
  };

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className="tag-more"
        aria-label={`${COPY.topicMore}：${topic.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          if (open) close(false);
          else setOpen(true);
        }}
      >
        <IconMore size={15} />
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={`${COPY.topicMore}：${topic.name}`}
            className="tag-menu pop-in"
            style={{ left: pos.left, top: pos.top, width: MENU_WIDTH }}
            onKeyDown={onKeyDown}
            onContextMenu={(e) => e.preventDefault()}
          >
            <button type="button" role="menuitem" className="tag-menu-item" onClick={() => run('rename')}>
              <IconEdit size={15} className="tag-menu-icon" />
              <span>{COPY.topicRename}</span>
            </button>
            <div className="tag-menu-sep" role="separator" />
            <button type="button" role="menuitem" className="tag-menu-item is-danger" onClick={() => run('delete')}>
              <IconTrash size={15} className="tag-menu-icon" />
              <span>{COPY.topicDelete}</span>
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}
