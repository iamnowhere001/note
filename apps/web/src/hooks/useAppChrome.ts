import { useEffect, useLayoutEffect, useRef } from 'react';
import { createScrollMemory } from '../app/scrollMemory.ts';

/**
 * 视图切换滚动复位 + 笔记流位置记忆（M184-01）：切到新视图回到顶部；回到看过的笔记流（首页筛选 / 标签）恢复上次位置；
 * 用 layout effect 在绘制前复位，避免从长列表下方切页时先画一帧旧滚动位置再跳顶（M100-02）。
 * 只记 .feed-scroll（首页 / 标签页的内部滚动容器）；其他视图仍由 window 滚动并回到顶部。
 */
export function useViewScrollMemory(key: string, skip: boolean): void {
  const memoryRef = useRef(createScrollMemory());
  const keyRef = useRef(key);
  keyRef.current = key;
  useEffect(() => {
    // scroll 不冒泡，用捕获阶段统一监听内部滚动容器
    const onScroll = (event: Event) => {
      const target = event.target;
      if (target instanceof HTMLElement && target.classList.contains('feed-scroll')) {
        memoryRef.current.save(keyRef.current, target.scrollTop);
      }
    };
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => document.removeEventListener('scroll', onScroll, true);
  }, []);
  useLayoutEffect(() => {
    if (skip) return;
    const scroller = document.querySelector<HTMLElement>('.feed-scroll');
    if (scroller) {
      scroller.scrollTop = memoryRef.current.restore(key);
      window.scrollTo(0, 0);
      return;
    }
    window.scrollTo(0, 0);
  }, [key, skip]);
}

/** 移动端侧栏抽屉：锁住背景滚动，Esc 关闭 */
export function useSidebarDrawer(open: boolean, setOpen: (open: boolean) => void): void {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, setOpen]);
}
