/** 文档/知识库通用「…」门户菜单（M68-01）：锚定定位、方向键循环、Esc 归还焦点、外部点击收起。 */
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IconMore } from '../Icon.tsx';
import { useMenuPopover } from '../ui/useMenuPopover.ts';

export interface DocsMenuItem {
  key: string;
  label: string;
  icon?: ReactNode;
  danger?: boolean;
  radio?: boolean;
  checked?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

interface Props {
  items: DocsMenuItem[];
  /** 触发按钮的 aria-label */
  label: string;
  menuLabel?: string;
  trigger?: ReactNode;
  triggerClassName?: string;
  className?: string;
  width?: number;
  onOpen?: () => void;
}

const ITEM_HEIGHT = 36;

export function DocsMenu({
  items,
  label,
  menuLabel,
  trigger,
  triggerClassName = 'docs-icon-btn',
  className = '',
  width = 188,
  onOpen,
}: Props) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const height = items.length * ITEM_HEIGHT + 12;
  const menuWidth = typeof window === 'undefined' ? width : Math.min(width, window.innerWidth - 16);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) btnRef.current?.focus();
  }, []);

  const { pos, onKeyDown } = useMenuPopover({
    open,
    onClose: close,
    triggerRef: btnRef,
    menuRef,
    anchor: { width: menuWidth, height, align: 'end', gap: 4 },
  });

  const toggle = () => {
    if (open) {
      close(false);
      return;
    }
    onOpen?.();
    setOpen(true);
  };

  return (
    <span className={`docs-menu-wrap ${className}`.trim()}>
      <button
        ref={btnRef}
        type="button"
        className={triggerClassName}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          toggle();
        }}
      >
        {trigger ?? <IconMore size={16} />}
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={menuLabel ?? label}
            className="docs-menu pop-in"
            style={{ left: pos.left, top: pos.top, width: menuWidth }}
            onKeyDown={onKeyDown}
            onClick={(e) => e.stopPropagation()}
          >
            {items.map((item) => (
              <button
                key={item.key}
                type="button"
                role={item.radio ? 'menuitemradio' : 'menuitem'}
                aria-checked={item.radio ? !!item.checked : undefined}
                disabled={item.disabled}
                className={`docs-menu-item${item.danger ? ' is-danger' : ''}${item.checked ? ' is-checked' : ''}`}
                onClick={() => {
                  close(true);
                  item.onSelect();
                }}
              >
                {item.icon ? <span className="docs-menu-icon">{item.icon}</span> : null}
                <span>{item.label}</span>
              </button>
            ))}
          </div>,
          document.body,
        )}
    </span>
  );
}