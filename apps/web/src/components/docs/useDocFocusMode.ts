/** 专注模式（M68-04）：仅文档页、不记忆；靠 body 标记驱动 CSS，卸载自动退出，不改侧栏开关状态。 */
import { useCallback, useEffect, useState } from 'react';

export interface DocFocusMode {
  focusMode: boolean;
  toggleFocus: () => void;
  exitFocus: () => void;
}

export function useDocFocusMode(): DocFocusMode {
  const [focusMode, setFocusMode] = useState(false);
  useEffect(() => {
    if (!focusMode) return;
    document.body.dataset.docsFocus = 'true';
    return () => {
      delete document.body.dataset.docsFocus;
    };
  }, [focusMode]);
  const toggleFocus = useCallback(() => setFocusMode((v) => !v), []);
  const exitFocus = useCallback(() => setFocusMode(false), []);
  return { focusMode, toggleFocus, exitFocus };
}
