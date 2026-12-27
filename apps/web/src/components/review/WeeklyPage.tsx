/**
 * 本周一页（M104-10）：每周回顾里的结构化一页（关键词 + 三条要点 + 一个问题）。
 * - 只在每周回顾展示：useLlmTaskReady('weekly.page') 且本周 ≥2 条可写笔记才出现入口；与周记批注并存、互不替代；
 * - 点开才请求；首次发送先出预览；已缓存只展示；沉默 / 失败行内可重试；
 * - 不自动写入笔记：底部「存为一张卡片」→ 预览正文 → 确认后走既有笔记创建通道，保存后可定位到这张卡片或复制正文。
 */
import { useEffect, useRef, useState } from 'react';
import { requestWeeklyPage } from '../../api/llm.ts';
import {
  isWeeklyPageEligible,
  markWeeklyPageNoticeSeen,
  readWeeklyPage,
  removeWeeklyPage,
  weeklyPageCacheKey,
  weeklyPageCardBody,
  weeklyPageNoticeSeen,
  weeklyPagePlainText,
  weeklyPageSendSummary,
  type WeeklyPageInput,
  type WeeklyPageLine,
} from '../../domain/ai/weeklyPage.ts';
import { useAnnotationRequest } from '../../hooks/useAnnotationRequest.ts';
import { useLlmTaskReady } from '../../hooks/useLlm.ts';
import { WEEKLY_PAGE_COPY as WP, weeklyPagePreviewBody, weeklyPagePreviewTitle } from '../../design/weeklyPageCopy.ts';
import { COPY } from '../../design/copy.ts';
import { llmProviderPreset } from '../../design/llmCopy.ts';
import { IconSparkles } from '../icons/Icon.tsx';
import '../../styles/weekly-page.css';

export interface WeeklyPageProps {
  input: WeeklyPageInput;
  onCreate: (content: string) => string | undefined;
  onLocate?: (noteId: string) => void;
  className?: string;
}

export function WeeklyPage({ input, onCreate, onLocate, className = '' }: WeeklyPageProps) {
  const llmReady = useLlmTaskReady('weekly.page');
  const stageKey = weeklyPageCacheKey(input);
  const [openKey, setOpenKey] = useState<string | null>(null);

  // 换周或笔记编辑/删除导致快照键变化：收起，不在新内容上残留展开态或自动请求
  useEffect(() => {
    setOpenKey(null);
  }, [stageKey]);

  useEffect(() => {
    if (!llmReady) setOpenKey(null);
  }, [llmReady]);

  if (!llmReady || !isWeeklyPageEligible(input)) return null;
  const open = openKey === stageKey;

  return (
    <div className={`weekly-page-row ${className}`.trim()}>
      {open ? (
        <WeeklyPageSheet input={input} onCreate={onCreate} onLocate={onLocate} onCollapse={() => setOpenKey(null)} />
      ) : (
        <button type="button" className="btn btn-text btn-sm weekly-page-entry" onClick={() => setOpenKey(stageKey)}>
          {WP.entry}
        </button>
      )}
    </div>
  );
}

function WeeklyPageSheet({
  input,
  onCreate,
  onLocate,
  onCollapse,
}: {
  input: WeeklyPageInput;
  onCreate: (content: string) => string | undefined;
  onLocate?: (noteId: string) => void;
  onCollapse: () => void;
}) {
  const stageKey = weeklyPageCacheKey(input);
  const rootRef = useRef<HTMLElement>(null);
  const req = useAnnotationRequest({
    input,
    stageKey,
    enabled: true,
    canAsk: true,
    autoAsk: true,
    readCached: readWeeklyPage,
    removeCached: removeWeeklyPage,
    noticeSeen: weeklyPageNoticeSeen,
    markNoticeSeen: markWeeklyPageNoticeSeen,
    request: (config, value, previous) => requestWeeklyPage(config, { ...value, previousPage: previous }),
    toPrevious: weeklyPagePlainText,
  });
  const { annotation: displayAnnotation, silenced, showPreview, busy, stopped, error, notice, stop } = req;
  const value: WeeklyPageLine | null = displayAnnotation && !showPreview ? displayAnnotation : null;
  const { confirmNotice, askAgain, retry } = req;

  const [saveOpen, setSaveOpen] = useState(false);
  const [savedBody, setSavedBody] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [copyState, setCopyState] = useState<'idle' | 'done' | 'failed'>('idle');
  const copyTimer = useRef<number | null>(null);

  const valueAt = value?.at ?? 0;
  useEffect(() => {
    setSaveOpen(false);
    setSavedBody(null);
    setSavedId(null);
    setSaveFailed(false);
    setCopyState('idle');
  }, [stageKey, valueAt]);
  useEffect(
    () => () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    },
    [],
  );

  const body = value ? weeklyPageCardBody(value, input.rangeLabel) : '';
  const copyBody = async () => {
    if (!body) return;
    try {
      await navigator.clipboard.writeText(body);
      setCopyState('done');
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopyState('idle'), 2000);
    } catch {
      setCopyState('failed');
    }
  };
  const confirmSave = () => {
    if (!body || savedBody !== null) return;
    try {
      const id = onCreate(body);
      setSavedId(typeof id === 'string' && id.length > 0 ? id : null);
      setSavedBody(body);
      setSaveOpen(false);
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  };

  const previewTitle = showPreview && notice
    ? weeklyPagePreviewTitle(llmProviderPreset(notice.provider).label, notice.model)
    : '';

  return (
    <section ref={rootRef} className="weekly-page-sheet" aria-label={WP.cardLabel} aria-busy={busy || undefined} tabIndex={-1}>
      <header className="weekly-page-head">
        <h3 className="weekly-page-title">{WP.cardLabel}</h3>
        <span className="weekly-page-range">{input.rangeLabel}</span>
        {value ? (
          <>
            <span className="weekly-page-badge">
              <IconSparkles size={10} aria-hidden="true" />
              <span>{WP.badge}</span>
            </span>
            {value.model ? <span className="weekly-page-model">{value.model}</span> : null}
          </>
        ) : null}
      </header>

      {showPreview ? (
        <div className="weekly-page-preview">
          <p className="weekly-page-preview-title">{previewTitle}</p>
          <p className="weekly-page-note">{weeklyPagePreviewBody(weeklyPageSendSummary(input))}</p>
          <div className="weekly-page-actions">
            <button type="button" className="btn btn-line btn-sm" onClick={confirmNotice}>
              {WP.previewSend}
            </button>
            <button
              type="button"
              className="btn btn-text btn-sm"
              onClick={() => {
                req.cancelPreview();
                onCollapse();
              }}
            >
              {WP.previewCancel}
            </button>
          </div>
        </div>
      ) : value ? (
        <div aria-live="polite">
          <div className="weekly-page-keys" aria-label={WP.keywordsLabel}>
            {value.keywords.map((keyword) => (
              <span key={keyword} className="weekly-page-key">
                {keyword}
              </span>
            ))}
          </div>
          <ol className="weekly-page-points" aria-label={WP.pointsLabel}>
            {value.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ol>
          <blockquote className="weekly-page-question">{value.question}</blockquote>
        </div>
      ) : busy ? (
        <p className="weekly-page-status" aria-live="polite">
          {WP.busy}
          <button type="button" className="btn btn-text btn-sm" onClick={stop}>
            {COPY.llmStop}
          </button>
        </p>
      ) : stopped ? (
        <p className="weekly-page-status" role="status" aria-live="polite">
          <span>{COPY.llmStopped}</span>
          <button type="button" className="btn btn-text btn-sm" disabled={busy} onClick={retry}>
            {WP.retry}
          </button>
        </p>
      ) : silenced ? (
        <p className="weekly-page-status" aria-live="polite">
          {WP.silence}
        </p>
      ) : null}

      {error ? (
        <p className="weekly-page-status" role="status" aria-live="polite">
          <span>{error}</span>
          <button type="button" className="btn btn-text btn-sm" disabled={busy} onClick={retry}>
            {WP.retry}
          </button>
        </p>
      ) : null}

      {value ? (
        <>
          <div className="weekly-page-actions">
            <button type="button" className="btn btn-line btn-sm" onClick={askAgain} disabled={busy}>
              {WP.again}
            </button>
            <button type="button" className="btn btn-text btn-sm" onClick={() => void copyBody()}>
              {copyState === 'done' ? WP.copied : WP.copy}
            </button>
            {savedBody === null ? (
              <button type="button" className="btn btn-text btn-sm" onClick={() => setSaveOpen(true)}>
                {WP.save}
              </button>
            ) : null}
            {savedBody !== null ? (
              <span className="weekly-page-saved" role="status">
                <span>{WP.saved}</span>
                {savedId && onLocate ? (
                  <button type="button" className="btn btn-text btn-sm" onClick={() => onLocate(savedId)}>
                    {WP.viewCard}
                  </button>
                ) : null}
              </span>
            ) : null}
            {copyState === 'failed' ? (
              <span className="weekly-page-status" role="status">
                {WP.copyFailed}
              </span>
            ) : null}
          </div>

          {saveOpen && savedBody === null ? (
            <div className="weekly-page-preview">
              <p className="weekly-page-preview-title">{WP.savePreviewTitle}</p>
              <pre className="weekly-page-preview-body">{body}</pre>
              <div className="weekly-page-actions">
                <button type="button" className="btn btn-line btn-sm" onClick={confirmSave}>
                  {WP.saveConfirm}
                </button>
                <button type="button" className="btn btn-text btn-sm" onClick={() => setSaveOpen(false)}>
                  {WP.saveCancel}
                </button>
                {saveFailed ? (
                  <span className="weekly-page-status" role="status">
                    {WP.saveFailed}
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}
        </>
      ) : null}

      {silenced && !showPreview ? (
        <div className="weekly-page-actions">
          <button type="button" className="btn btn-text btn-sm" onClick={req.openAsk} disabled={busy}>
            {WP.retry}
          </button>
        </div>
      ) : null}

      <p className="weekly-page-note">{WP.note}</p>

      <div className="weekly-page-actions">
        <button type="button" className="btn btn-text btn-sm" onClick={onCollapse}>
          {COPY.collapse}
        </button>
      </div>
    </section>
  );
}
