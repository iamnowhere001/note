import { useEffect } from 'react';

/** 视图切换回到顶部（定位笔记 #/note/:id 时交给 useFocusNote 居中定位） */
export function useViewScrollReset(key: string, skip: boolean): void {
  useEffect(() => {
    if (skip) return;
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
