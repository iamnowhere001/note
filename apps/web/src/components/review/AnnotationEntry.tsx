/**
 * 批注入口（ADR-0033 · P1 笔记与回顾）：收起时只占一行小字按钮（请它批注 / 查看批注），
 * 点开才按需加载 AnnotationNote 并自动发起一次（首次发送仍先出预览；已有缓存只展示）。
 * 关闭大模型增强或正文过短时整块不渲染；不自动发请求，不引入首屏依赖。
 */
import { lazy, Suspense, useEffect, useState, type TouchEvent } from 'react';
import { COPY } from '../../design/copy.ts';
import { isAnnotationInputEligible, readAnnotationForInput, type AnnotationInput } from '../../domain/ai/annotation.ts';
import { useLlmTaskReady } from '../../hooks/useLlm.ts';

const AnnotationNoteLazy = lazy(() => import('./AnnotationNote.tsx').then((m) => ({ default: m.AnnotationNote })));

export interface AnnotationEntryProps {
  input: AnnotationInput;
  now?: number;
  /** 容器附加类（间距由调用方决定，避免引入首屏样式） */
  className?: string;
}

export function AnnotationEntry({ input, now, className = '' }: AnnotationEntryProps) {
  const llmReady = useLlmTaskReady('annotation.single');
  const stageKey = `${input.noteId}:${input.content}`;
  const [openKey, setOpenKey] = useState<string | null>(null);

  // 换卡（回顾舞台复用同一组件）：收起上一张的批注，不在新卡上残留展开态
  useEffect(() => {
    setOpenKey(null);
  }, [stageKey]);

  useEffect(() => {
    if (!llmReady) setOpenKey(null);
  }, [llmReady]);

  if (!llmReady || !isAnnotationInputEligible(input)) return null;
  const open = openKey === stageKey;
  const cached = open ? null : readAnnotationForInput(input);

  const stopSwipe = (e: TouchEvent) => e.stopPropagation();

  return (
    <div className={className} onTouchStart={stopSwipe}>
      {open ? (
        <Suspense fallback={null}>
          <AnnotationNoteLazy
            input={input}
            label={COPY.annotLabel}
            now={now}
            autoAsk
            onCollapse={() => setOpenKey(null)}
          />
        </Suspense>
      ) : (
        <button type="button" className="btn btn-text btn-sm" onClick={() => setOpenKey(stageKey)}>
          {cached ? COPY.annotView : COPY.annotAsk}
        </button>
      )}
    </div>
  );
}