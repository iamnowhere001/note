/** 「按一下试试」按键捕获（M85-01）：监听态在捕获阶段拦截键盘（不触发全局快捷键、不关设置弹窗），Esc 退出，纯修饰键与 Tab 让出。 */
import { useEffect, useRef } from 'react';
import { isBareModifierKey } from '../../domain/shortcuts/catalog.ts';

export interface ShortcutProbeParams {
  listening: boolean;
  onPress: (e: KeyboardEvent) => void;
  onExit: () => void;
}

export function useShortcutProbe({ listening, onPress, onExit }: ShortcutProbeParams): void {
  const latest = useRef({ onPress, onExit });
  latest.current = { onPress, onExit };

  useEffect(() => {
    if (!listening) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        latest.current.onExit();
        return;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (isBareModifierKey(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      latest.current.onPress(e);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [listening]);
}