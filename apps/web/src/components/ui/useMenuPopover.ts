import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react';
import { placeSubmenu, submenuCompact } from './menuSubmenu.ts';

const MENU_ITEM_SELECTOR = '[role="menuitem"], [role="menuitemradio"]';

export interface MenuAnchor {
  width: number;
  height: number;
  /** end：菜单右边贴触发按钮右边（「…」更多按钮默认）；start：菜单左边贴按钮左边 */
  align?: 'start' | 'end';
  gap?: number;
  offsetX?: number;
}

export interface MenuSubmenuConfig {
  /** 桌面端子菜单宽度（右侧浮出；空间不足翻左） */
  width: number;
  /** 窄屏阈值：宽度小于该值时子菜单内联展开（默认 560） */
  compactWidth?: number;
  /** 主菜单与子菜单水平间距（默认 6） */
  gap?: number;
  /** 视口边缘留白（默认 8） */
  edge?: number;
  /** 子菜单相对触发项顶部的偏移（默认 -6） */
  offsetY?: number;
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
  /** 传则启用 `data-subtrigger` / `data-submenu` 多级子菜单（键盘、定位、窄屏内联与 Esc 逐层关闭） */
  submenu?: MenuSubmenuConfig;
  /** 外部点击 / 窗口变化自动收起（默认：传了 anchor 就开启） */
  dismiss?: boolean;
  /** 打开时首个聚焦项（默认第一个菜单项） */
  getInitialItem?: (menu: HTMLElement) => HTMLElement | null;
  /** 调用方自行处理键盘 */
  keyboard?: boolean;
  /** Tab 时是否收起（笔记内嵌菜单由外层笔记管理焦点，传 false 保持原行为） */
  closeOnTab?: boolean;
}

interface MenuPopoverResult<SubmenuId extends string> {
  pos: { left: number; top: number } | null;
  onKeyDown: (e: ReactKeyboardEvent<HTMLElement>) => void;
  /** 当前打开的子菜单 id（未启用子菜单时恒为 null） */
  sub: SubmenuId | null;
  /** 桌面端子菜单的视口坐标；窄屏内联展开时为 null */
  subPos: { left: number; top: number } | null;
  /** 窄屏内联展开模式 */
  compact: boolean;
  /** 打开子菜单（桌面端按触发项位置浮出，窄屏内联展开） */
  openSub: (id: SubmenuId, trigger: HTMLElement) => void;
  /** 已打开同一子菜单则收起，否则打开 */
  toggleSub: (id: SubmenuId, trigger: HTMLElement) => void;
  /** 悬停展开（窄屏或已打开同一子菜单时不处理） */
  hoverSub: (id: SubmenuId, trigger: HTMLElement) => void;
  /** 收起子菜单；传 restoreFocus 时焦点回到触发项 */
  closeSub: (restoreFocus?: boolean) => void;
}

/**
 * 菜单 / 下拉浮层统一行为：锚定定位（翻转 + 钳制）、首项聚焦、方向键循环、Home/End、
 * 可选多级子菜单（右侧优先 / 空间不足翻左 / 窄屏内联 / 方向键与 Esc 逐层关闭）、
 * Esc 关闭并归还焦点、Tab 收起、外部点击与视口变化收起。
 * 规范见 docs/design/design-system.md（Menu / Popover）。
 */
export function useMenuPopover<SubmenuId extends string = string>({
  open,
  onClose,
  triggerRef,
  menuRef,
  anchor,
  submenu,
  dismiss,
  getInitialItem,
  keyboard = true,
  closeOnTab = true,
}: Options): MenuPopoverResult<SubmenuId> {
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const [sub, setSub] = useState<SubmenuId | null>(null);
  const [subPos, setSubPos] = useState<{ left: number; top: number } | null>(null);
  const [compact, setCompact] = useState(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const getInitialRef = useRef(getInitialItem);
  getInitialRef.current = getInitialItem;
  const posRef = useRef(pos);
  posRef.current = pos;
  const subRef = useRef(sub);
  subRef.current = sub;
  /** 悬停展开的子菜单与展开时刻：紧随其后的同一次点击视为确认展开，不立刻收起 */
  const hoverOpenedRef = useRef<{ id: SubmenuId; at: number } | null>(null);

  const anchored = anchor !== undefined;
  const width = anchor?.width ?? 0;
  const height = anchor?.height ?? 0;
  const align = anchor?.align ?? 'end';
  const gap = anchor?.gap ?? 4;
  const offsetX = anchor?.offsetX ?? 0;
  const hasSubmenu = submenu !== undefined;
  const subWidth = submenu?.width ?? 0;
  const compactWidth = submenu?.compactWidth ?? 560;
  const subGap = submenu?.gap ?? 6;
  const subEdge = submenu?.edge ?? 8;
  const subOffsetY = submenu?.offsetY ?? -6;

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
    if (hasSubmenu) setCompact(submenuCompact(window.innerWidth, compactWidth));
  }, [open, anchored, triggerRef, width, height, align, gap, offsetX, hasSubmenu, compactWidth]);

  // 打开后聚焦首个菜单项（锚定菜单等坐标算好再聚焦）
  useEffect(() => {
    if (!open) return;
    if (anchored && !pos) return;
    const menu = menuRef.current;
    if (!menu) return;
    const target = getInitialRef.current ? getInitialRef.current(menu) : menu.querySelector<HTMLElement>(MENU_ITEM_SELECTOR);
    target?.focus();
  }, [open, anchored, pos, menuRef]);

  // 关闭后清空子菜单状态，避免下次打开残留
  useEffect(() => {
    if (open) return;
    hoverOpenedRef.current = null;
    setSub(null);
    setSubPos(null);
    setCompact(false);
  }, [open]);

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

  const closeSub = useCallback(
    (restoreFocus = false) => {
      const id = subRef.current;
      hoverOpenedRef.current = null;
      setSub(null);
      setSubPos(null);
      if (restoreFocus && id) {
        menuRef.current?.querySelector<HTMLElement>(`[data-subtrigger="${id}"]`)?.focus();
      }
    },
    [menuRef],
  );

  const focusFirstInSub = useCallback(
    (id: SubmenuId) => {
      window.requestAnimationFrame(() => {
        const submenuEl = menuRef.current?.querySelector<HTMLElement>(`[data-submenu="${id}"]`);
        submenuEl?.querySelector<HTMLElement>(MENU_ITEM_SELECTOR)?.focus();
      });
    },
    [menuRef],
  );

  const openSub = useCallback(
    (id: SubmenuId, trigger: HTMLElement) => {
      if (!hasSubmenu) return;
      if (submenuCompact(window.innerWidth, compactWidth)) {
        setCompact(true);
        setSubPos(null);
        setSub(id);
        return;
      }
      setCompact(false);
      const rect = trigger.getBoundingClientRect();
      const parentTop = posRef.current?.top;
      setSubPos(
        placeSubmenu({
          parentLeft: posRef.current?.left ?? null,
          anchorRight: rect.right,
          menuWidth: width,
          subWidth,
          viewportWidth: window.innerWidth,
          triggerTop: parentTop !== undefined ? parentTop + trigger.offsetTop : rect.top,
          edge: subEdge,
          gap: subGap,
          offsetY: subOffsetY,
        }),
      );
      setSub(id);
    },
    [hasSubmenu, compactWidth, width, subWidth, subEdge, subGap, subOffsetY],
  );

  const toggleSub = useCallback(
    (id: SubmenuId, trigger: HTMLElement) => {
      if (subRef.current === id) {
        // 鼠标移入触发 hoverSub 后紧跟的 click 属于「点开」同一次操作，保持展开；
        // 其余情况点击已展开的触发器视为收起（窄屏内联开关与手点收起都靠它）。
        const hovered = hoverOpenedRef.current;
        if (hovered && hovered.id === id && Date.now() - hovered.at < 400) {
          hoverOpenedRef.current = null;
          return;
        }
        hoverOpenedRef.current = null;
        closeSub();
        return;
      }
      hoverOpenedRef.current = null;
      openSub(id, trigger);
    },
    [closeSub, openSub],
  );

  const hoverSub = useCallback(
    (id: SubmenuId, trigger: HTMLElement) => {
      if (!hasSubmenu) return;
      if (submenuCompact(window.innerWidth, compactWidth) || subRef.current === id) return;
      hoverOpenedRef.current = { id, at: Date.now() };
      openSub(id, trigger);
    },
    [hasSubmenu, compactWidth, openSub],
  );

  const onKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLElement>) => {
      if (!keyboard) return;
      const menu = menuRef.current;
      if (!menu) return;
      const active = document.activeElement as HTMLElement | null;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (subRef.current !== null) closeSub(true);
        else onCloseRef.current(true);
        return;
      }
      if (e.key === 'Tab') {
        if (closeOnTab) onCloseRef.current(false);
        return;
      }
      if (hasSubmenu && e.key === 'ArrowRight') {
        const id = active?.dataset.subtrigger as SubmenuId | undefined;
        if (id && active) {
          e.preventDefault();
          openSub(id, active);
          focusFirstInSub(id);
        }
        return;
      }
      if (hasSubmenu && e.key === 'ArrowLeft') {
        if (subRef.current !== null && active?.closest('[data-submenu]')) {
          e.preventDefault();
          closeSub(true);
        }
        return;
      }
      const items = [...menu.querySelectorAll<HTMLElement>(MENU_ITEM_SELECTOR)];
      const idx = active ? items.indexOf(active) : -1;
      if (e.key === 'ArrowDown') {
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
      }
    },
    [keyboard, closeOnTab, menuRef, hasSubmenu, closeSub, openSub, focusFirstInSub],
  );

  return { pos, onKeyDown, sub, subPos, compact, openSub, toggleSub, hoverSub, closeSub };
}
