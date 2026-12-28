/** 链接浮条状态与收起（M153-01）：光标落进链接时重算位置；离开链接 / 扩展选区 / 焦点移出正文即收起。 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { EditorView } from '@milkdown/kit/prose/view';
import { computeLinkBubble, type LinkBubbleInfo } from './linkBubble.ts';
import { SELECTION_CHROME } from './useSelectionBar.ts';

export interface LinkBubbleHandle {
  bubble: LinkBubbleInfo | null;
  reposition: (view: EditorView | null | undefined) => void;
  clear: () => void;
}

function sameBubble(a: LinkBubbleInfo | null, b: LinkBubbleInfo | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.x === b.x && a.y === b.y && a.href === b.href && a.kind === b.kind && a.from === b.from && a.to === b.to;
}

export function useLinkBubble(hide: boolean): LinkBubbleHandle {
  const [bubble, setBubble] = useState<LinkBubbleInfo | null>(null);
  const hideRef = useRef(hide);
  hideRef.current = hide;
  const clear = useCallback(() => setBubble(null), []);
  const reposition = useCallback((view: EditorView | null | undefined) => {
    const next = computeLinkBubble(view, hideRef.current);
    setBubble((prev) => (sameBubble(prev, next) ? prev : next));
  }, []);

  useEffect(() => {
    if (hide) setBubble(null);
  }, [hide]);

  useEffect(() => {
    const onInteractOutside = (e: Event) => {
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest(SELECTION_CHROME)) return;
      setBubble(null);
    };
    document.addEventListener('pointerdown', onInteractOutside, true);
    document.addEventListener('focusin', onInteractOutside, true);
    return () => {
      document.removeEventListener('pointerdown', onInteractOutside, true);
      document.removeEventListener('focusin', onInteractOutside, true);
    };
  }, []);

  return { bubble, reposition, clear };
}