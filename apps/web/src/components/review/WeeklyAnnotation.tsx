/**
 * 周记批注（L2，ADR-0034）：每周回顾页里的一条跨卡页边旁注「看见 + 一问」。
 * - 只在每周回顾展示：useLlmReady() 且本周 ≥2 张可批注笔记才出现入口；
 * - 点开才请求；首次发送先出本周片段预览（独立标记）；已缓存只展示；沉默中性；失败行内重试；
 * - 每次展开只自动邀请一次；换周/笔记变化导致快照键变化时由外层收起，不自动重发。
 */
import { useEffect, useRef, useState } from 'react';
import { requestWeeklyAnnotation } from '../../api/llm.ts';
import {
  isWeeklyAnnotationEligible,
  markWeeklyAnnotationNoticeSeen,
  readWeeklyAnnotation,
  removeWeeklyAnnotation,
  weeklyAnnotationCacheKey,
  weeklyAnnotationNoticeSeen,
  weeklyAnnotationPlainText,
  weeklyAnnotationSendSummary,
  type WeeklyAnnotationInput,
  type WeeklyAnnotationLine,
} from '../../domain/ai/weeklyAnnotation.ts';
import { useAnnotationRequest } from '../../hooks/useAnnotationRequest.ts';
import { useLlmTaskReady } from '../../hooks/useLlm.ts';
import { annotPreviewTitle, annotWeeklyPreviewBody } from '../../design/annotationCopy.ts';
import { COPY } from '../../design/copy.ts';
import { llmProviderPreset } from '../../design/llmCopy.ts';
import { IconSparkles } from '../icons/Icon.tsx';
import '../../styles/annotation.css';

export interface WeeklyAnnotationProps {
  input: WeeklyAnnotationInput;
  className?: string;
}

export function WeeklyAnnotation({ input, className = '' }: WeeklyAnnotationProps) {
  const llmReady = useLlmTaskReady('annotation.weekly');
  const stageKey = weeklyAnnotationCacheKey(input);
  const [openKey, setOpenKey] = useState<string | null>(null);

  // 换周或笔记编辑/删除导致快照键变化：收起，不在新内容上残留展开态或自动请求
  useEffect(() => {
    setOpenKey(null);
  }, [stageKey]);

  useEffect(() => {
    if (!llmReady) setOpenKey(null);
  }, [llmReady]);

  if (!llmReady || !isWeeklyAnnotationEligible(input)) return null;
  const open = openKey === stageKey;

  return (
    <div className={`weekly-annot-row ${className}`.trim()}>
      {open ? (
        <WeeklyNote input={input} onCollapse={() => setOpenKey(null)} />
      ) : (
        <button type="button" className="btn btn-text btn-sm weekly-annot-entry" onClick={() => setOpenKey(stageKey)}>
          {COPY.annotWeekly}
        </button>
      )}
    </div>
  );
}

function WeeklyNote({ input, onCollapse }: { input: WeeklyAnnotationInput; onCollapse: () => void }) {
  const stageKey = weeklyAnnotationCacheKey(input);
  const rootRef = useRef<HTMLElement>(null);
  const req = useAnnotationRequest({
    input,
    stageKey,
    enabled: true,
    canAsk: true,
    autoAsk: true,
    readCached: readWeeklyAnnotation,
    removeCached: removeWeeklyAnnotation,
    noticeSeen: weeklyAnnotationNoticeSeen,
    markNoticeSeen: markWeeklyAnnotationNoticeSeen,
    request: (config, value, previous) => requestWeeklyAnnotation(config, { ...value, previousAnnotation: previous }),
    toPrevious: weeklyAnnotationPlainText,
  });
  const { annotation: displayAnnotation, silenced, showPreview, busy, stopped, error, notice, stop } = req;
  const value: WeeklyAnnotationLine | null = displayAnnotation && !showPreview ? displayAnnotation : null;
  const { openAsk, confirmNotice, askAgain, retry } = req;
  const clearOne = () => {
    req.clearOne();
    rootRef.current?.focus();
  };

  const previewTitle = showPreview && notice
    ? annotPreviewTitle(llmProviderPreset(notice.provider).label, notice.model)
    : '';
  const text = showPreview
    ? previewTitle
    : busy && !displayAnnotation
      ? COPY.annotBusy
      : silenced
        ? COPY.annotWeeklySilence
        : '';

  const classes = [
    'annot',
    'weekly-annot',
    displayAnnotation && !showPreview ? 'is-ai' : '',
    silenced && !showPreview ? 'is-silence' : '',
    showPreview ? 'is-preview' : '',
    busy ? 'is-busy' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <aside
      ref={rootRef}
      className={classes}
      aria-label={COPY.annotWeekly}
      aria-busy={busy || undefined}
      tabIndex={-1}
    >
      <span className="annot-rail" aria-hidden="true" />
      <div className="annot-body">
        {showPreview ? (
          <div className="annot-preview">
            <p className="annot-preview-title">{text}</p>
            <p className="annot-preview-body">{annotWeeklyPreviewBody(weeklyAnnotationSendSummary(input))}</p>
            <div className="annot-actions">
              <button type="button" className="btn btn-line btn-sm" onClick={confirmNotice}>
                {COPY.annotPreviewSend}
              </button>
              <button type="button" className="btn btn-text btn-sm" onClick={req.cancelPreview}>
                {COPY.annotPreviewCancel}
              </button>
            </div>
          </div>
        ) : value ? (
          <div className="annot-weekly-value" aria-live="polite">
            <div className="annot-weekly-keywords">
              {value.keywords.map((keyword) => (
                <span key={keyword} className="annot-weekly-keyword">
                  {keyword}
                </span>
              ))}
            </div>
            <p className="annot-text annot-weekly-lines">
              <span className="annot-weekly-tension">{value.tension}</span>
              {value.question}
            </p>
          </div>
        ) : text.length > 0 ? (
          <p className="annot-text" aria-live="polite">
            {text}
          </p>
        ) : null}

        {displayAnnotation && !showPreview ? (
          <div className="annot-meta">
            <span className="annot-sign weekly-annot-sign">
              <IconSparkles size={10} aria-hidden="true" />
              <span>{COPY.annotBadge}</span>
            </span>
            {displayAnnotation.model ? <span className="annot-model">{displayAnnotation.model}</span> : null}
            <span className="annot-actions">
              <button type="button" className="btn btn-text btn-sm annot-action" disabled={busy} onClick={askAgain}>
                {COPY.annotWeeklyAgain}
              </button>
              <button type="button" className="btn btn-text btn-sm annot-action" onClick={clearOne}>
                {COPY.annotClearOne}
              </button>
            </span>
          </div>
        ) : null}

        {!displayAnnotation && !showPreview && !silenced ? (
          <div className="annot-meta">
            <span className="annot-actions">
              <button
                type="button"
                className="btn btn-text btn-sm annot-action"
                disabled={busy}
                onClick={openAsk}
              >
                {busy ? COPY.annotBusy : COPY.annotAsk}
              </button>
            </span>
          </div>
        ) : null}

        {silenced && !showPreview ? (
          <div className="annot-meta">
            <span className="annot-actions">
              <button
                type="button"
                className="btn btn-text btn-sm annot-action"
                disabled={busy}
                onClick={openAsk}
              >
                {COPY.annotAsk}
              </button>
            </span>
          </div>
        ) : null}

        {busy ? (
          <p className="annot-stopped" role="status">
            <button type="button" className="btn btn-text btn-sm annot-action" onClick={stop}>
              {COPY.llmStop}
            </button>
          </p>
        ) : stopped ? (
          <p className="annot-error annot-stopped" role="status" aria-live="polite">
            <span>{COPY.llmStopped}</span>
            <button type="button" className="btn btn-text btn-sm annot-action" disabled={busy} onClick={retry}>
              {COPY.annotRetry}
            </button>
          </p>
        ) : error ? (
          <p className="annot-error" role="status" aria-live="polite">
            <span>{error}</span>
            <button type="button" className="btn btn-text btn-sm annot-action" disabled={busy} onClick={retry}>
              {COPY.annotRetry}
            </button>
          </p>
        ) : null}

        <p className="weekly-annot-note">{COPY.annotWeeklyNote}</p>

        <div className="annot-foot">
          <button type="button" className="btn btn-text btn-sm annot-action" onClick={onCollapse}>
            {COPY.collapse}
          </button>
        </div>
      </div>
    </aside>
  );
}