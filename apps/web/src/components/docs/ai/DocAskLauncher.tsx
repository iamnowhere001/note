/** 阅读态选区问 AI 的浮条入口（M104-06）：在 .docs-paper 里选中一段时，选区上方出现「问 AI」。 */
import { useEffect, useState } from 'react';
import { DOC_AI_COPY } from '../../../design/docAiCopy.ts';
import { isDocSelectionEligible } from '../../../domain/docs/ai/selectionAsk.ts';
import { IconSparkles } from '../../icons/Icon.tsx';

interface Props {
  onAsk: (text: string) => void;
}

interface Pos {
  x: number;
  y: number;
  text: string;
}

function selectionInPaper(): { text: string; rect: DOMRect } | null {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
  const text = sel.toString().trim();
  if (text.length === 0) return null;
  const node = sel.anchorNode;
  const el = node instanceof Element ? node : node?.parentElement ?? null;
  if (!el || !el.closest('.docs-paper')) return null;
  const rect = sel.getRangeAt(0).getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return null;
  return { text, rect };
}

export function DocAskLauncher({ onAsk }: Props) {
  const [pos, setPos] = useState<Pos | null>(null);

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const found = selectionInPaper();
      if (!found || !isDocSelectionEligible(found.text)) {
        setPos(null);
        return;
      }
      const half = 90;
      const maxX = Math.max(half, window.innerWidth - half);
      const x = Math.min(Math.max(found.rect.left + found.rect.width / 2, half), maxX);
      const y = Math.max(56, found.rect.top);
      setPos((prev) => (prev && prev.text === found.text && prev.x === x && prev.y === y ? prev : { x, y, text: found.text }));
    };
    const schedule = () => {
      if (frame === 0) frame = window.requestAnimationFrame(measure);
    };
    document.addEventListener('selectionchange', schedule);
    document.addEventListener('pointerup', schedule);
    document.addEventListener('keyup', schedule);
    return () => {
      document.removeEventListener('selectionchange', schedule);
      document.removeEventListener('pointerup', schedule);
      document.removeEventListener('keyup', schedule);
      if (frame !== 0) window.cancelAnimationFrame(frame);
    };
  }, []);

  if (!pos) return null;
  return (
    <div className="doc-ask-launcher" role="toolbar" aria-label={DOC_AI_COPY.docAskTrigger} style={{ left: pos.x, top: pos.y }}>
      <button
        type="button"
        className="doc-ask-launcher-btn"
        // 按下时不清掉文档选区，点击后再带着选区快照打开旁注抽屉
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          const text = pos.text;
          setPos(null);
          onAsk(text);
        }}
      >
        <IconSparkles size={12} className="docs-sel-ai-glyph" />
        {DOC_AI_COPY.docAskTrigger}
      </button>
    </div>
  );
}