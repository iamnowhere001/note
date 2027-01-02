import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE =
  'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

interface Options {
  /** 是否处于打开状态（组件常驻、按 open 切换时传入） */
  active?: boolean;
  /** 传则接管 Esc 关闭（输入法组合期间不触发） */
  onEscape?: () => void;
  /** 暂时让出键盘接管（例如上层还有搜索弹层） */
  paused?: boolean;
  /** 打开时焦点落点：容器本身（默认）/ 第一个可聚焦项 / 不干预 */
  initialFocus?: 'container' | 'first' | 'none';
  /** 捕获阶段监听（灯箱等需要先于输入控件处理按键） */
  capture?: boolean;
  /** 关闭后焦点归还失败时的兜底选择器 */
  fallbackFocusSelector?: string;
  /** 是否锁住 body 滚动（默认锁） */
  lockScroll?: boolean;
  /** 关闭后是否自动归还焦点（默认归还；调用方自行管理焦点时传 false） */
  restoreFocus?: boolean;
}

/**
 * 模态弹层的统一可访问性行为：打开聚焦、Tab 圈定在容器内、Esc 关闭、锁背景滚动、卸载时归还焦点。
 * 所有 Dialog / 灯箱 / 搜索弹层共用这一份实现（规范见 docs/design/design-system.md）。
 */
export function useDialogA11y(
  ref: RefObject<HTMLElement | null>,
  {
    active = true,
    onEscape,
    paused = false,
    initialFocus = 'container',
    capture = false,
    fallbackFocusSelector,
    lockScroll = true,
    restoreFocus = true,
  }: Options = {},
): void {
  const onEscapeRef = useRef(onEscape);
  onEscapeRef.current = onEscape;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useEffect(() => {
    if (!active) return;
    const root = ref.current;
    if (!root) return;
    const origin = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow = document.body.style.overflow;
    if (lockScroll) document.body.style.overflow = 'hidden';
    if (initialFocus === 'container') {
      // 子元素已用 autoFocus 抢到焦点时不覆盖它
      if (!root.contains(document.activeElement)) root.focus({ preventScroll: true });
    } else if (initialFocus === 'first') {
      root.querySelector<HTMLElement>(FOCUSABLE)?.focus({ preventScroll: true });
    }

    const onKey = (e: KeyboardEvent) => {
      if (pausedRef.current) return;
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') {
        if (!onEscapeRef.current || e.defaultPrevented) return;
        e.preventDefault();
        e.stopPropagation();
        onEscapeRef.current();
        return;
      }
      if (e.key !== 'Tab' || e.defaultPrevented) return;
      const node = ref.current;
      if (!node) return;
      const items = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (n) => n.offsetParent !== null || n === document.activeElement,
      );
      if (items.length === 0) {
        e.preventDefault();
        node.focus({ preventScroll: true });
        return;
      }
      const first = items[0]!;
      const last = items[items.length - 1]!;
      const cur = document.activeElement;
      if (!cur || !node.contains(cur)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && (cur === first || cur === node)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && cur === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey, capture);
    return () => {
      window.removeEventListener('keydown', onKey, capture);
      if (lockScroll) document.body.style.overflow = prevOverflow;
      if (!restoreFocus) return;
      if (origin && origin !== document.body && origin.isConnected) origin.focus({ preventScroll: true });
      else if (fallbackFocusSelector) document.querySelector<HTMLElement>(fallbackFocusSelector)?.focus();
    };
  }, [active, ref, initialFocus, capture, lockScroll, fallbackFocusSelector, restoreFocus]);
}
