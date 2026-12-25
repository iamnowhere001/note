/** IME 组合输入守卫（M88-02 抽离）：window 捕获阶段截住编辑器快捷键，并同步 composing 标记。 */
import { useEffect, type RefObject } from 'react';

export function useImeGuard(composingRef: RefObject<boolean>): void {
  useEffect(() => {
    const onKeyCapture = (e: KeyboardEvent) => {
      if (!(e.isComposing || e.keyCode === 229 || composingRef.current)) return;
      e.stopPropagation();
      if (e.key === 'Tab') e.preventDefault();
    };
    const onCompositionStart = () => {
      composingRef.current = true;
    };
    const onCompositionEnd = () => {
      composingRef.current = false;
    };
    window.addEventListener('keydown', onKeyCapture, true);
    window.addEventListener('compositionstart', onCompositionStart, true);
    window.addEventListener('compositionend', onCompositionEnd, true);
    return () => {
      window.removeEventListener('keydown', onKeyCapture, true);
      window.removeEventListener('compositionstart', onCompositionStart, true);
      window.removeEventListener('compositionend', onCompositionEnd, true);
    };
  }, [composingRef]);
}
