/** 文档/知识库通用「…」门户菜单（M68-01）：锚定定位、方向键循环、Esc 归还焦点、外部点击收起。 */
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IconMore } from '../Icon.tsx';
import { useMenuPopover } from '../ui/useMenuPopover.ts';

export interface DocsMenuItem {
  key: string;
  label: string;
  /** 右侧次要信息（如切换器里的文档数），不参与菜单语义名称 */
  meta?: string;
  icon?: ReactNode;
  danger?: boolean;
  radio?: boolean;
  checked?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

interface Props {
  /** 菜单项；传函数时仅在展开后生成，树行等高频渲染场景避免空转构建菜单项与图标 */
  items: DocsMenuItem[] | (() => DocsMenuItem[]);
  /** 触发按钮的 aria-label */
  label: string;
  menuLabel?: string;
  trigger?: ReactNode;
  triggerClassName?: string;
  className?: string;
  width?: number;
  /** 浮层附加类名（用于按菜单定制行高、分隔线等样式） */
  menuClassName?: string;
  /** 对齐方式：end 贴触发按钮右边（「…」默认），start 贴左边（知识库切换器） */
  align?: 'start' | 'end';
  /** 单行高度，用于估算浮层高度并决定是否向上翻转 */
  itemHeight?: number;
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
  menuClassName = '',
  align = 'end',
  itemHeight = ITEM_HEIGHT,
  onOpen,
}: Props) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const list = open ? (typeof items === 'function' ? items() : items) : null;
  const height = (list?.length ?? 0) * itemHeight + 12;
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
    anchor: { width: menuWidth, height, align, gap: 4 },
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
            className={`docs-menu pop-in${menuClassName ? ` ${menuClassName}` : ''}`}
            style={{ left: pos.left, top: pos.top, width: menuWidth }}
            onKeyDown={onKeyDown}
            onClick={(e) => e.stopPropagation()}
          >
            {(list ?? []).map((item) => (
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
                {item.icon ? (
                  <span className="docs-menu-icon" aria-hidden="true">
                    {item.icon}
                  </span>
                ) : null}
                <span className="docs-menu-label">{item.label}</span>
                {item.meta ? <span className="docs-menu-meta">{item.meta}</span> : null}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </span>
  );
}