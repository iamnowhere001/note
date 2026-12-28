import { useCallback, useEffect, useRef, useState } from 'react';
import { parseHash } from '../app/router.ts';
import { feedScroller, scrollPageTop } from '../app/scroll.ts';

/** 新笔记反馈：占位句轮换 + 「墨迹未干」光环；在列表视图下方记下时回到顶部，让新卡出现在眼前 */
export function useFreshNote() {
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const [freshId, setFreshId] = useState<string | null>(null);
  const freshTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (freshTimer.current !== null) window.clearTimeout(freshTimer.current);
    },
    [],
  );

  const onNoteCreated = useCallback((id: string) => {
    setPlaceholderIndex((i) => i + 1);
    setFreshId(id);
    if (freshTimer.current !== null) window.clearTimeout(freshTimer.current);
    freshTimer.current = window.setTimeout(() => setFreshId(null), 1600);
    // 在下方阅读时从吸顶输入台记下：回到顶部让刚生成的笔记出现在眼前
    const view = parseHash(location.hash).view;
    const scroller = feedScroller();
    if ((view === 'all' || view === 'tag') && scroller && scroller.scrollTop > 64) scrollPageTop(scroller);
  }, []);

  return { placeholderIndex, freshId, onNoteCreated };
}