import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react';

const MENU_ITEM_SELECTOR = '[role="menuitem"], [role="menuitemradio"]';

export interface MenuAnchor {
  width: number;
  height: number;
  /** end：菜单右边贴触发按钮右边（「…」更多按钮默认）；start：菜单左边贴按钮左边 */
  align?: 'start' | 'end';
  gap?: number;
  offsetX?: number;
}

interface Options {
  open: boolean;
  onClose: (returnFocus: boolean) => void;
  /** 触发按钮：定位锚点 + 点击自身不关闭 */
  triggerRef?: RefObject<HTMLElement | null>;
  /** 菜单根节点（Portal 菜单为浮层根） */
  menuRef: RefObject<HTMLElement | null>;
  /** 传则按触发元素计算浮层坐标（视口钳制、底部放不下向上翻） */
  anchor?: MenuAnchor;
  /** 外部点击 / 窗口变化自动收起（默认：传了 anchor 就开启） */
  dismiss?: boolean;
  /** 打开时首个聚焦项（默认第一个菜单项） */
  getInitialItem?: (menu: HTMLElement) => HTMLElement | null;
  /** 调用方自行处理键盘（如带多级子菜单） */
  keyboard?: boolean;
  /** Tab 时是否收起（笔记内嵌菜单由外层笔记管理焦点，传 false 保持原行为） */
  closeOnTab?: boolean;
}

/**
 * 菜单 / 下拉浮层统一行为：锚定定位（翻转 + 钳制）、首项聚焦、方向键循环、Home/End、
 * Esc 关闭并归还焦点、Tab 收起、外部点击与视口变化收起。
 * 规范见 docs/design/design-system.md（Menu / Popover）。
 */
export function useMenuPopover({
  open,
  onClose,
  triggerRef,
  menuRef,
  anchor,
  dismiss,
  getInitialItem,
  keyboard = true,
  closeOnTab = true,
}: Options): { pos: { left: number; top: number } | null; onKeyDown: (e: ReactKeyboardEvent<HTMLElement>) => void } {
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const getInitialRef = useRef(getInitialItem);
  getInitialRef.current = getInitialItem;

  const anchored = anchor !== undefined;
  const width = anchor?.width ?? 0;
  const height = anchor?.height ?? 0;
  const align = anchor?.align ?? 'end';
  const gap = anchor?.gap ?? 4;
  const offsetX = anchor?.offsetX ?? 0;

  // 锚定定位：贴边对齐 + 视口钳制 + 底部放不下向上翻
  useLayoutEffect(() => {
    if (!open || !anchored) {
      setPos(null);
      return;
    }
    const btn = triggerRef?.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const rawLeft = align === 'start' ? rect.left + offsetX : rect.right - width + offsetX;
    const left = Math.max(8, Math.min(rawLeft, window.innerWidth - width - 8));
    let top = rect.bottom + gap;
    if (top + height > window.innerHeight - 8) top = Math.max(8, rect.top - height - gap);
    setPos({ left, top });
  }, [open, anchored, triggerRef, width, height, align, gap, offsetX]);

  // 打开后聚焦首个菜单项（锚定菜单等坐标算好再聚焦）
  useEffect(() => {
    if (!open) return;
    if (anchored && !pos) return;
    const menu = menuRef.current;
    if (!menu) return;
    const target = getInitialRef.current ? getInitialRef.current(menu) : menu.querySelector<HTMLElement>(MENU_ITEM_SELECTOR);
    target?.focus();
  }, [open, anchored, pos, menuRef]);

  // 外部点击 / 窗口尺寸与滚动变化时收起
  const shouldDismiss = dismiss ?? anchored;
  useEffect(() => {
    if (!open || !shouldDismiss) return;
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (target && (menuRef.current?.contains(target) || triggerRef?.current?.contains(target))) return;
      onCloseRef.current(false);
    };
    const close = () => onCloseRef.current(false);
    document.addEventListener('pointerdown', onPointer);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [open, shouldDismiss, menuRef, triggerRef]);

  const onKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLElement>) => {
      if (!keyboard) return;
      const menu = menuRef.current;
      if (!menu) return;
      const items = [...menu.querySelectorAll<HTMLElement>(MENU_ITEM_SELECTOR)];
      const idx = items.indexOf(document.activeElement as HTMLElement);
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current(true);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (items.length > 0) items[(idx + 1 + items.length) % items.length]?.focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (items.length > 0) items[(idx - 1 + items.length) % items.length]?.focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        items[0]?.focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        items[items.length - 1]?.focus();
      } else if (e.key === 'Tab' && closeOnTab) {
        onCloseRef.current(false);
      }
    },
    [keyboard, closeOnTab, menuRef],
  );

  return { pos, onKeyDown };
}