import { useRef } from 'react';
import { COPY } from '../design/copy.ts';
import { IconRestore, IconTrash } from './Icon.tsx';
import { useMenuPopover } from './ui/useMenuPopover.ts';

interface TrashMenuProps {
  onRestore: () => void;
  onDeleteForever?: () => void;
  onClose: () => void;
}

/** 回收站卡片「…」菜单：恢复 / 彻底删除（ADR-0029） */
export function TrashMenu({ onRestore, onDeleteForever, onClose }: TrashMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  // 内嵌在回收站卡片里：定位与外部点击由 TrashView 托管，这里只管焦点与键盘
  const { onKeyDown } = useMenuPopover({
    open: true,
    onClose: () => onClose(),
    menuRef: ref,
    dismiss: false,
  });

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