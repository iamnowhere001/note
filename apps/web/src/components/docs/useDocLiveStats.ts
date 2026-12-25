/** 编辑中实时派生（M88-06）：节流解析当前内容产出大纲与字数，供右侧实时大纲与共享头部元信息。 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { countChars } from '../../domain/docs/markdown.ts';
import type { OutlineEntry } from '../../domain/docs/outline.ts';
import { parseDocCached } from './parse.ts';

export interface LiveDocStats {
  words: number;
  toc: OutlineEntry[];
}

export function useDocLiveStats(
  docId: string,
  initialTitle: string,
  initialContent: string,
  onOutline?: (toc: OutlineEntry[]) => void,
): { stats: LiveDocStats; schedule: (title: string, content: string) => void } {
  const [stats, setStats] = useState<LiveDocStats>(() => {
    const parsed = parseDocCached(docId, initialContent);
    return { words: countChars(initialTitle.trim()) + countChars(parsed.plainText), toc: parsed.toc };
  });
  const latest = useRef({ title: initialTitle, content: initialContent });
  const timer = useRef<number | null>(null);
  const outlineRef = useRef(onOutline);
  outlineRef.current = onOutline;

  const compute = useCallback(() => {
    const parsed = parseDocCached(docId, latest.current.content);
    const next: LiveDocStats = {
      words: countChars(latest.current.title.trim()) + countChars(parsed.plainText),
      toc: parsed.toc,
    };
    setStats(next);
    outlineRef.current?.(next.toc);
  }, [docId]);

  const schedule = useCallback(
    (title: string, content: string) => {
      latest.current = { title, content };
      if (timer.current !== null) return;
      timer.current = window.setTimeout(() => {
        timer.current = null;
        compute();
      }, 200);
    },
    [compute],
  );

  useEffect(() => {
    outlineRef.current?.(stats.toc);
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { stats, schedule };
}
