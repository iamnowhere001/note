/**
 * 周记批注（L2，ADR-0034）：每周回顾页里的一条跨卡页边旁注「看见 + 一问」。
 * - 只在每周回顾展示：useLlmReady() 且本周 ≥2 张可批注卡片才出现入口；
 * - 点开才请求；首次发送先出本周片段预览（独立标记）；已缓存只展示；沉默中性；失败行内重试；
 * - 每次展开只自动邀请一次；换周/卡片变化导致快照键变化时由外层收起，不自动重发。
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { requestWeeklyAnnotation } from '../api/llm.ts';
import { readActiveLlmConfig } from '../domain/prefs/llmPrefs.ts';
import type { LlmConfig } from '../domain/ai/llmConfig.ts';
import {
  isWeeklyAnnotationEligible,
  markWeeklyAnnotationNoticeSeen,
  readWeeklyAnnotation,
  removeWeeklyAnnotation,
  weeklyAnnotationCacheKey,
  weeklyAnnotationNoticeSeen,
  weeklyAnnotationSendSummary,
  type WeeklyAnnotationInput,
  type WeeklyAnnotationLine,
} from '../domain/ai/weeklyAnnotation.ts';
import { useLlmReady } from '../hooks/useLlm.ts';
import { annotPreviewTitle, annotWeeklyPreviewBody } from '../design/annotationCopy.ts';
import { COPY } from '../design/copy.ts';
import { llmErrorText, llmProviderPreset } from '../design/llmCopy.ts';
import { IconSparkles } from './Icon.tsx';
import '../styles/annotation.css';

export interface WeeklyAnnotationProps {
  input: WeeklyAnnotationInput;
  className?: string;
}

export function WeeklyAnnotation({ input, className = '' }: WeeklyAnnotationProps) {
  const llmReady = useLlmReady();
  const stageKey = weeklyAnnotationCacheKey(input);
  const [openKey, setOpenKey] = useState<string | null>(null);

  // 换周或卡片编辑/删除导致快照键变化：收起，不在新内容上残留展开态或自动请求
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
  const stageKeyRef = useRef(stageKey);
  stageKeyRef.current = stageKey;
  const autoAskedRef = useRef(false);
  const rootRef = useRef<HTMLElement>(null);

  const [clearedKey, setClearedKey] = useState<string | null>(null);
  const cached = useMemo(
    () => (clearedKey === stageKey ? null : readWeeklyAnnotation(input)),
    [clearedKey, stageKey, input],
  );
  const [generated, setGenerated] = useState<{ key: string; line: WeeklyAnnotationLine } | null>(null);
  const [silenceKey, setSilenceKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<LlmConfig | null>(null);

  const displayAnnotation = generated?.key === stageKey ? generated.line : cached;
  const silenced = silenceKey === stageKey && !displayAnnotation;
  const showPreview = notice !== null && !busy;

  const runRequest = async (config: LlmConfig, previous: string | null) => {
    if (busy) return;
    const reqKey = stageKey;
    setBusy(true);
    setError(null);
    const res = await requestWeeklyAnnotation(config, { ...input, previousAnnotation: previous });
    if (stageKeyRef.current !== reqKey) return;
    setBusy(false);
    if (res.status === 'ok') {
      setGenerated({ key: reqKey, line: res.annotation });
      setSilenceKey(null);
    } else if (res.status === 'silence') {
      setSilenceKey(reqKey);
      setGenerated(null);
    } else {
      setError(llmErrorText(res.code));
    }
  };

  const openAsk = () => {
    if (busy) return;
    const config = readActiveLlmConfig();
    if (!config) {
      setError(llmErrorText('off'));
      return;
    }
    setError(null);
    if (!weeklyAnnotationNoticeSeen()) {
      setNotice(config);
      return;
    }
    void runRequest(config, null);
  };

  // 展开即邀请一次：每次挂载只自动发起一次；已有缓存、取消预览、清除或快照变化后都不自动重发
  useEffect(() => {
    if (autoAskedRef.current) return;
    autoAskedRef.current = true;
    if (displayAnnotation || busy || notice) return;
    openAsk();
    // openAsk 每次渲染重建，但只在挂载后的首次邀请时需要执行
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const confirmNotice = () => {
    if (!notice || busy) return;
    const config = notice;
    markWeeklyAnnotationNoticeSeen();
    setNotice(null);
    void runRequest(config, null);
  };

  const askAgain = () => {
    const current = displayAnnotation;
    if (!current || busy) return;
    const config = readActiveLlmConfig();
    if (!config) {
      setError(llmErrorText('off'));
      return;
    }
    setError(null);
    void runRequest(config, current.text);
  };

  const retry = () => {
    if (busy) return;
    const config = readActiveLlmConfig();
    if (!config) {
      setError(llmErrorText('off'));
      return;
    }
    setError(null);
    void runRequest(config, displayAnnotation ? displayAnnotation.text : null);
  };

  const clearOne = () => {
    removeWeeklyAnnotation(input);
    setClearedKey(stageKey);
    setGenerated(null);
    setSilenceKey(null);
    setError(null);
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
        : displayAnnotation
          ? displayAnnotation.text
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
              <button type="button" className="btn btn-text btn-sm" onClick={() => setNotice(null)}>
                {COPY.annotPreviewCancel}
              </button>
            </div>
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
                onClick={() => void openAsk()}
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
                onClick={() => void openAsk()}
              >
                {COPY.annotAsk}
              </button>
            </span>
          </div>
        ) : null}

        {error ? (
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