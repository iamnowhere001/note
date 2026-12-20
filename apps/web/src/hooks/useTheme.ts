/** 主题：system / light / dark，写 documentElement[data-theme] 并持久化到 localStorage */
import { useEffect, useState } from 'react';
import { readStored } from '../app/router.ts';
import type { ThemeMode } from '../types.ts';

export function normalizeTheme(v: string | null): ThemeMode {
  return v === 'light' || v === 'dark' || v === 'system' ? v : 'light';
}

export function useTheme(): [ThemeMode, (mode: ThemeMode) => void] {
  const [theme, setTheme] = useState<ThemeMode>(() => normalizeTheme(readStored('note.theme', 'light')));

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = theme;
    try {
      localStorage.setItem('note.theme', theme);
    } catch {
      // 本地存储不可用时仅本次会话生效
    }
  }, [theme]);

  return [theme, setTheme];
}
