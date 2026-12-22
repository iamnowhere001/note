import { useEffect, useRef, type KeyboardEvent } from 'react';
import { COPY } from '../design/copy.ts';
import { IconRestore, IconTrash } from './Icon.tsx';

interface TrashMenuProps {
  onRestore: () => void;
  onDeleteForever?: () => void;
  onClose: () => void;
}

/** 回收站卡片「…」菜单：恢复 / 彻底删除（ADR-0029） */
export function TrashMenu({ onRestore, onDeleteForever, onClose }: TrashMenuProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
  }, []);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);
    if (items.length === 0) return;
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(current + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(current - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Tab') {
      onClose();
    }
  };

  return (
    <div ref={ref} role="menu" aria-label={COPY.trashMenuLabel} className="memo-menu trash-menu" onKeyDown={onKeyDown}>
      <button
        type="button"
        role="menuitem"
        className="memo-menu-item"
        onClick={(e) => {
          e.stopPropagation();
          onRestore();
        }}
      >
        <IconRestore size={15} />
        {COPY.restore}
      </button>
      {onDeleteForever && (
        <>
          <div className="memo-menu-sep" role="separator" />
          <button
            type="button"
            role="menuitem"
            className="memo-menu-item is-danger"
            onClick={(e) => {
              e.stopPropagation();
              onDeleteForever();
            }}
          >
            <IconTrash size={15} />
            {COPY.deleteForever}
          </button>
        </>
      )}
    </div>
  );
}