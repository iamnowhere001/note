/** 全局快捷键：⌘K 搜索、⌘N / ⌘/ 新笔记聚焦、⌘, 设置（IME 组合期间不触发，修饰键组合不拦截输入） */
import { useEffect, type Dispatch, type SetStateAction } from 'react';
import { parseHash } from '../app/router.ts';

interface ShortcutDeps {
  navigate: (hash: string) => void;
  setSearchOpen: Dispatch<SetStateAction<boolean>>;
  setFocusTick: Dispatch<SetStateAction<number>>;
}

export function useShortcuts({ navigate, setSearchOpen, setFocusTick }: ShortcutDeps): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      } else if (key === '/' || key === 'n') {
        e.preventDefault();
        if (parseHash(location.hash).view !== 'all') navigate('#/');
        setFocusTick((t) => t + 1);
      } else if (e.key === ',') {
        e.preventDefault();
        navigate('#/settings');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate, setSearchOpen, setFocusTick]);
}
