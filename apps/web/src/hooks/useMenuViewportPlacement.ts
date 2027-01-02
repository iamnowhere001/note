/**
 * 卡片菜单视口避让（M193-01）：仅在 Android 壳启用。
 * 菜单挂载后按最近滚动容器（卡片流 .feed-scroll / 弹窗滚动区）的可视范围测量，空间不足自动向上翻转或限高滚动；
 * 懒加载的「请它批注」菜单项出现导致高度变化时通过 ResizeObserver 复算。
 */
import { useLayoutEffect, useState, type RefObject } from 'react';
import { isAndroidShell } from '../app/runtime.ts';
import { placeMenu } from './menuPlacement.ts';

export interface MenuViewportPlacement {
  /** 向上展开（贴近底部时翻转） */
  up: boolean;
  /** 高度上限（px）；空间足够时为 undefined，保持菜单自然高度 */
  maxHeight?: number;
}

const UPSIDE_DOWN_SELECTOR = '.memo-menu';

function findScrollHost(el: HTMLElement): HTMLElement | null {
  let node = el.parentElement;
  while (node && node !== document.body && node !== document.documentElement) {
    const style = getComputedStyle(node);
    if (/(auto|scroll)/.test(style.overflowY) || /(auto|scroll)/.test(style.overflow)) return node;
    node = node.parentElement;
  }
  return null;
}

export function useMenuViewportPlacement(menuRef: RefObject<HTMLElement | null>): MenuViewportPlacement {
  const [placement, setPlacement] = useState<MenuViewportPlacement>({ up: false });

  useLayoutEffect(() => {
    if (!isAndroidShell()) return;
    const menu = menuRef.current;
    const anchor = menu?.parentElement ?? null;
    if (!menu || !anchor || !menu.matches(UPSIDE_DOWN_SELECTOR)) return;
    let raf = 0;
    let disposed = false;

    const apply = () => {
      if (disposed || !menu.isConnected) return;
      const host = findScrollHost(menu);
      const hostRect = host?.getBoundingClientRect();
      const viewTop = Math.max(0, hostRect?.top ?? 0);
      const viewBottom = Math.min(window.innerHeight, hostRect?.bottom ?? window.innerHeight);
      const anchorRect = anchor.getBoundingClientRect();
      const border = Math.max(0, menu.offsetHeight - menu.clientHeight);
      // 已限高时 offsetHeight 被压小，scrollHeight 才是自然内容高度；两者取大保证结果稳定不抖动
      const natural = Math.max(menu.offsetHeight, menu.scrollHeight + border);
      const result = placeMenu({
        anchorTop: anchorRect.top,
        anchorBottom: anchorRect.bottom,
        menuHeight: natural,
        viewTop,
        viewBottom,
      });
      const next: MenuViewportPlacement = {
        up: result.side === 'up',
        maxHeight: result.capped ? Math.max(1, Math.floor(result.maxHeight)) : undefined,
      };
      setPlacement((prev) => (prev.up === next.up && prev.maxHeight === next.maxHeight ? prev : next));
    };

    const schedule = () => {
      if (disposed) return;
      window.cancelAnimationFrame(raf);
      raf = window.requestAnimationFrame(apply);
    };

    apply();
    const host = findScrollHost(menu);
    window.addEventListener('resize', schedule);
    host?.addEventListener('scroll', schedule, { passive: true });
    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(schedule);
      observer.observe(menu);
    }
    return () => {
      disposed = true;
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', schedule);
      host?.removeEventListener('scroll', schedule);
      observer?.disconnect();
    };
  }, [menuRef]);

  return placement;
}
