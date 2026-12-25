/** 文档/知识库通用「…」门户菜单（M68-01）：锚定定位、方向键循环、Esc 归还焦点、外部点击收起。 */
import type { ReactNode } from 'react';
import { IconMore } from '../icons/Icon.tsx';
import { MenuItem, MenuPortal, MenuTrigger, useAnchoredMenu } from '../ui/Menu.tsx';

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
  const menuWidth = typeof window === 'undefined' ? width : Math.min(width, window.innerWidth - 16);
  const resolveItems = (): DocsMenuItem[] => (typeof items === 'function' ? items() : items);
  const { open, toggle, close, triggerRef, menuRef, pos, onKeyDown } = useAnchoredMenu({
    anchor: (isOpen) => ({
      width: menuWidth,
      height: (isOpen ? resolveItems().length : 0) * itemHeight + 12,
      align,
      gap: 4,
    }),
    onOpen,
  });
  // 未展开时不构建菜单项（树行等高频渲染场景避免空转构建图标）
  const list = open ? resolveItems() : null;
  return (
    <span className={`docs-menu-wrap ${className}`.trim()}>
      <MenuTrigger buttonRef={triggerRef} open={open} onClick={toggle} className={triggerClassName} label={label}>
        {trigger ?? <IconMore size={16} />}
      </MenuTrigger>
      <MenuPortal
        open={open}
        pos={pos}
        menuRef={menuRef}
        onKeyDown={onKeyDown}
        ariaLabel={menuLabel ?? label}
        width={menuWidth}
        panelClassName={`docs-menu pop-in${menuClassName ? ` ${menuClassName}` : ''}`}
        stopClick
      >
        {(list ?? []).map((item) => (
          <MenuItem
            key={item.key}
            className="docs-menu-item"
            icon={item.icon}
            iconWrapClassName="docs-menu-icon"
            labelClassName="docs-menu-label"
            meta={item.meta}
            danger={item.danger}
            radio={item.radio}
            checked={item.checked}
            disabled={item.disabled}
            onClick={() => {
              close(true);
              item.onSelect();
            }}
          >
            {item.label}
          </MenuItem>
        ))}
      </MenuPortal>
    </span>
  );
}