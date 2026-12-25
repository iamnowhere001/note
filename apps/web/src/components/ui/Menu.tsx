/**
 * 下拉菜单原语（M92-03）：把锚定菜单的 open 状态、锚定浮层、触发按钮、菜单项、分隔线与子菜单外壳收敛到一处。
 * 样式仍由调用方类名决定（tag-menu / memo-menu / docs-menu），DOM 结构与 aria 语义保持不变。
 */
import {
  useCallback,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { IconCheck, IconChevron } from '../icons/Icon.tsx';
import type { MenuPoint } from './menuSubmenu.ts';
import { useMenuPopover, type MenuAnchor, type MenuSubmenuConfig } from './useMenuPopover.ts';

export interface AnchoredMenuOptions {
  /** 固定锚定尺寸，或按当前 open 状态动态给出（如菜单项懒构建时需要按条目数估算高度） */
  anchor: MenuAnchor | ((open: boolean) => MenuAnchor);
  submenu?: MenuSubmenuConfig;
  dismiss?: boolean;
  closeOnTab?: boolean;
  keyboard?: boolean;
  /** 每次打开前回调（如 DocsMenu 懒构建菜单项） */
  onOpen?: () => void;
}

export interface AnchoredMenu<SubId extends string> {
  open: boolean;
  toggle: () => void;
  close: (returnFocus: boolean) => void;
  triggerRef: RefObject<HTMLButtonElement | null>;
  menuRef: RefObject<HTMLDivElement | null>;
  pos: MenuPoint | null;
  onKeyDown: (e: ReactKeyboardEvent<HTMLElement>) => void;
  sub: SubId | null;
  subPos: MenuPoint | null;
  compact: boolean;
  openSub: (id: SubId, trigger: HTMLElement) => void;
  toggleSub: (id: SubId, trigger: HTMLElement) => void;
  hoverSub: (id: SubId, trigger: HTMLElement) => void;
  closeSub: (restoreFocus?: boolean) => void;
}

/** 锚定菜单状态：open / toggle / close(returnFocus) + 定位、键盘、子菜单与外部点击收起 */
export function useAnchoredMenu<SubId extends string = string>({
  anchor,
  submenu,
  dismiss,
  closeOnTab,
  keyboard,
  onOpen,
}: AnchoredMenuOptions): AnchoredMenu<SubId> {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  const resolvedAnchor = typeof anchor === 'function' ? anchor(open) : anchor;
  const pop = useMenuPopover<SubId>({
    open,
    onClose: close,
    triggerRef,
    menuRef,
    anchor: resolvedAnchor,
    submenu,
    dismiss,
    closeOnTab,
    keyboard,
  });

  const toggle = useCallback(() => {
    if (open) {
      close(false);
      return;
    }
    onOpen?.();
    setOpen(true);
  }, [open, close, onOpen]);

  return { ...pop, open, toggle, close, triggerRef, menuRef };
}

export interface MenuTriggerProps {
  buttonRef: RefObject<HTMLButtonElement | null>;
  open: boolean;
  onClick: () => void;
  /** 触发按钮类名（tag-more / top-crumb-more / docs-icon-btn …） */
  className: string;
  /** 无障碍名称 */
  label: string;
  title?: string;
  children: ReactNode;
}

/** 菜单触发按钮：aria-haspopup/aria-expanded 与阻止冒泡统一 */
export function MenuTrigger({ buttonRef, open, onClick, className, label, title, children }: MenuTriggerProps) {
  return (
    <button
      ref={buttonRef}
      type="button"
      className={className}
      aria-label={label}
      aria-haspopup="menu"
      aria-expanded={open}
      title={title}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {children}
    </button>
  );
}

export interface MenuPortalWrapper {
  className?: string;
  /** true：容器承接 left/top/width（主面板改为普通子节点），用于带子菜单的页面菜单 */
  positioned?: boolean;
}

export interface MenuPortalProps {
  open: boolean;
  pos: MenuPoint | null;
  menuRef: RefObject<HTMLDivElement | null>;
  onKeyDown: (e: ReactKeyboardEvent<HTMLElement>) => void;
  ariaLabel: string;
  width: number;
  /** 主面板（role=menu）类名 */
  panelClassName: string;
  /** 传则包一层容器作为子菜单挂载点；不传时主面板即 Portal 根节点 */
  wrapper?: MenuPortalWrapper;
  /** 主面板点击不冒泡（位于可点击容器内时使用） */
  stopClick?: boolean;
  children: ReactNode;
  /** 子菜单节点（仅 wrapper 模式有效） */
  submenu?: ReactNode;
}

/** 锚定菜单浮层：open 且已定位时 Portal 到 body，屏蔽右键菜单并按需阻止点击冒泡 */
export function MenuPortal({
  open,
  pos,
  menuRef,
  onKeyDown,
  ariaLabel,
  width,
  panelClassName,
  wrapper,
  stopClick,
  children,
  submenu,
}: MenuPortalProps) {
  if (!open || !pos) return null;
  const style = { left: pos.left, top: pos.top, width };
  const preventContext = (e: ReactMouseEvent) => e.preventDefault();
  const onClick = stopClick ? (e: ReactMouseEvent) => e.stopPropagation() : undefined;
  if (wrapper) {
    return createPortal(
      <div
        ref={menuRef}
        className={wrapper.className}
        style={wrapper.positioned ? style : undefined}
        onKeyDown={onKeyDown}
        onContextMenu={preventContext}
        onClick={onClick}
      >
        <div role="menu" aria-label={ariaLabel} className={panelClassName} style={wrapper.positioned ? undefined : style}>
          {children}
        </div>
        {submenu}
      </div>,
      document.body,
    );
  }
  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={ariaLabel}
      className={panelClassName}
      style={style}
      onKeyDown={onKeyDown}
      onContextMenu={preventContext}
      onClick={onClick}
    >
      {children}
    </div>,
    document.body,
  );
}

export interface MenuItemProps {
  /** 基础类名（tag-menu-item / memo-menu-item / docs-menu-item） */
  className: string;
  children: ReactNode;
  icon?: ReactNode;
  /** 图标外层容器类名（DocsMenu 用 docs-menu-icon 包一层并 aria-hidden） */
  iconWrapClassName?: string;
  /** 文案外层类名（如单选子项截断 min-w-0 flex-1 truncate） */
  labelClassName?: string;
  meta?: ReactNode;
  danger?: boolean;
  radio?: boolean;
  checked?: boolean;
  /** 选中时在尾部显示对勾 */
  checkIcon?: boolean;
  disabled?: boolean;
  onClick?: (e: ReactMouseEvent<HTMLButtonElement>) => void;
}

/** 菜单项按钮：普通项 / 单选项（menuitemradio）、危险态、禁用态、次要文案与尾部勾选 */
export function MenuItem({
  className,
  children,
  icon,
  iconWrapClassName,
  labelClassName,
  meta,
  danger,
  radio,
  checked,
  checkIcon,
  disabled,
  onClick,
}: MenuItemProps) {
  return (
    <button
      type="button"
      role={radio ? 'menuitemradio' : 'menuitem'}
      aria-checked={radio ? !!checked : undefined}
      disabled={disabled}
      className={`${className}${danger ? ' is-danger' : ''}${checked ? ' is-checked' : ''}`}
      onClick={onClick}
    >
      {icon ? iconWrapClassName ? <span className={iconWrapClassName} aria-hidden="true">{icon}</span> : icon : null}
      <span className={labelClassName}>{children}</span>
      {meta !== undefined && meta !== null ? <span className="docs-menu-meta">{meta}</span> : null}
      {checkIcon && checked ? <IconCheck size={14} className="tag-menu-check" /> : null}
    </button>
  );
}

/** 菜单分隔线 */
export function MenuSeparator({ className = 'tag-menu-sep' }: { className?: string }) {
  return <div className={className} role="separator" />;
}

export interface MenuSubTriggerProps {
  id: string;
  expanded: boolean;
  onActivate: (trigger: HTMLButtonElement) => void;
  onHover: (trigger: HTMLButtonElement) => void;
  className?: string;
  danger?: boolean;
  /** 点击时阻止冒泡（侧栏行内菜单用） */
  stopClick?: boolean;
  /** 禁用（如非列表块不能缩进） */
  disabled?: boolean;
  icon?: ReactNode;
  children: ReactNode;
}

/** 子菜单触发项：data-subtrigger + aria-expanded + 右侧箭头，点击/悬停展开交由 useMenuPopover 状态驱动 */
export function MenuSubTrigger({
  id,
  expanded,
  onActivate,
  onHover,
  className = 'tag-menu-item tag-menu-trigger',
  danger,
  stopClick,
  disabled,
  icon,
  children,
}: MenuSubTriggerProps) {
  return (
    <button
      type="button"
      role="menuitem"
      aria-haspopup="menu"
      aria-expanded={expanded}
      data-subtrigger={id}
      disabled={disabled}
      className={`${className}${danger ? ' is-danger' : ''}`}
      onClick={(e) => {
        if (stopClick) e.stopPropagation();
        if (!disabled) onActivate(e.currentTarget);
      }}
      onMouseEnter={(e) => {
        if (!disabled) onHover(e.currentTarget);
      }}
    >
      {icon}
      {children}
      <IconChevron size={12} className="tag-menu-chevron" />
    </button>
  );
}

export interface MenuSubmenuPanelProps {
  id: string;
  ariaLabel: string;
  compact: boolean;
  pos: MenuPoint | null;
  width: number;
  /** 桌面端浮出子菜单类名（各菜单样式不同） */
  floatingClassName: string;
  children: ReactNode;
}

/** 子菜单外壳：窄屏内联展开，桌面端按 useMenuPopover 坐标浮出；桌面端尚无坐标时不渲染 */
export function MenuSubmenuPanel({ id, ariaLabel, compact, pos, width, floatingClassName, children }: MenuSubmenuPanelProps) {
  if (!compact && !pos) return null;
  return (
    <div
      role="menu"
      aria-label={ariaLabel}
      data-submenu={id}
      className={compact ? 'tag-menu tag-menu-sub-inline' : floatingClassName}
      style={compact || !pos ? undefined : { left: pos.left, top: pos.top, width }}
    >
      {children}
    </div>
  );
}

/** 宿主托管定位的内嵌菜单（笔记「…」/ 回收站）只需键盘导航：不接管定位与外部点击 */
export function useInlineMenuKeyboard(
  menuRef: RefObject<HTMLElement | null>,
  onClose: () => void,
  closeOnTab = true,
): (e: ReactKeyboardEvent<HTMLElement>) => void {
  const { onKeyDown } = useMenuPopover({ open: true, onClose, menuRef, dismiss: false, closeOnTab });
  return onKeyDown;
}