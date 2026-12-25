import { useRef } from 'react';
import { COPY } from '../../design/copy.ts';
import { IconRestore, IconTrash } from '../icons/Icon.tsx';
import { MenuItem, MenuSeparator, useInlineMenuKeyboard } from '../ui/Menu.tsx';

interface TrashMenuProps {
  onRestore: () => void;
  onDeleteForever?: () => void;
  onClose: () => void;
}

/** 回收站笔记「…」菜单：恢复 / 彻底删除（ADR-0029） */
export function TrashMenu({ onRestore, onDeleteForever, onClose }: TrashMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  // 内嵌在回收站笔记里：定位与外部点击由 TrashView 托管，这里只管焦点与键盘
  const onKeyDown = useInlineMenuKeyboard(ref, () => onClose());

  return (
    <div ref={ref} role="menu" aria-label={COPY.trashMenuLabel} className="memo-menu trash-menu" onKeyDown={onKeyDown}>
      <MenuItem
        className="memo-menu-item"
        icon={<IconRestore size={15} />}
        onClick={(e) => {
          e.stopPropagation();
          onRestore();
        }}
      >
        {COPY.restore}
      </MenuItem>
      {onDeleteForever && (
        <>
          <MenuSeparator className="memo-menu-sep" />
          <MenuItem
            className="memo-menu-item"
            danger
            icon={<IconTrash size={15} />}
            onClick={(e) => {
              e.stopPropagation();
              onDeleteForever();
            }}
          >
            {COPY.deleteForever}
          </MenuItem>
        </>
      )}
    </div>
  );
}