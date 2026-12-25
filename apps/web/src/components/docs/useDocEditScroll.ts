/** 进出编辑滚动保持（M88-06）：进入前记录阅读位置，退出编辑后恢复原滚动位置不跳顶。 */
import { useCallback, useLayoutEffect, useRef } from 'react';

export function useDocEditScroll(editing: boolean): { capture: () => void } {
  const savedTop = useRef(0);
  const prevEditing = useRef(editing);
  useLayoutEffect(() => {
    if (prevEditing.current && !editing) window.scrollTo({ top: savedTop.current });
    prevEditing.current = editing;
  }, [editing]);
  const capture = useCallback(() => {
    savedTop.current = Math.max(0, Math.round(window.scrollY));
  }, []);
  return { capture };
}
