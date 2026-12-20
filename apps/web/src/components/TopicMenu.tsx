import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { COPY } from '../design/copy.ts';
import type { SavedSearch } from '../domain/search/savedSearches.ts';
import { IconEdit, IconMore, IconTrash } from './Icon.tsx';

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
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    setPos(null);
    if (returnFocus) btnRef.current?.focus();
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    const btn = btnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const left = Math.max(8, Math.min(rect.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - 8));
    let top = rect.bottom + 4;
    if (top + MENU_HEIGHT > window.innerHeight - 8) top = Math.max(8, rect.top - MENU_HEIGHT - 4);
    setPos({ left, top });
  }, [open]);

  useEffect(() => {
    if (!open || !pos) return;
    menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
  }, [open, pos]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (target && (menuRef.current?.contains(target) || btnRef.current?.contains(target))) return;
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

  const onMenuKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
    const idx = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(idx + 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(idx - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Tab') {
      close(false);
    }
  };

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
            onKeyDown={onMenuKey}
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
