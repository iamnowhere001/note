/** 阅读字体偏好 Hook：启动即应用根元素 CSS 变量，变更写回 localStorage（仅本设备） */
import { useEffect, useState } from 'react';
import { applyFontPrefs, readFontPrefs, writeFontPrefs, type FontPrefs } from '../domain/prefs/fontPrefs.ts';

export function useFontPrefs(): [FontPrefs, (next: FontPrefs) => void] {
  const [prefs, setPrefs] = useState<FontPrefs>(() => readFontPrefs());

  useEffect(() => {
    applyFontPrefs(prefs, document.documentElement);
    writeFontPrefs(prefs);
  }, [prefs]);

  return [prefs, setPrefs];
}
