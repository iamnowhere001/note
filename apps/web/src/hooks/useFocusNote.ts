import { useEffect, useRef } from 'react';
import { COPY } from '../design/copy.ts';

/** 定位到 #/note/:id 指定的卡片：找到时滚动居中并短暂高亮；找不到时清晰提示一次。 */
export function useFocusNote(opts: {
  focusId: string | null;
  version: number;
  showToast: (message: string) => void;
}): void {
  const { focusId, version, showToast } = opts;
  const handledRef = useRef<string | null>(null);
  const missingRef = useRef<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!focusId) {
      handledRef.current = null;
      missingRef.current = null;
      return;
    }
    const el = document.querySelector<HTMLElement>(`[data-note-id="${CSS.escape(focusId)}"]`);
    if (!el) {
      if (missingRef.current !== focusId) {
        missingRef.current = focusId;
        showToast(COPY.noteNotFound);
      }
      return;
    }
    missingRef.current = null;
    if (handledRef.current === focusId) return;
    handledRef.current = focusId;
    el.scrollIntoView({ block: 'center' });
    el.classList.remove('is-located');
    void el.offsetWidth;
    el.classList.add('is-located');
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => el.classList.remove('is-located'), 2400);
  }, [focusId, version, showToast]);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );
}