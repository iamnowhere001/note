/** 文档选区问 AI · 旁注抽屉（M104-06）：桌面右侧 320px、移动端底部半屏；解释 / 反问 / 找相关卡片（本机联想召回）。
 *  - 只在 doc.selection 功能就绪（总开关开 + 配置完整 + 该任务开关未关）时渲染；不写文档、不改正文；
 *  - 先读本机缓存（note.doc.ai.v1.*）；未命中按「首次发送预览（每设备一次）→ 发送」；沉默 / 失败均行内呈现，不弹 Toast。 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { requestDocSelection } from '../../../api/llm.ts';
import { COPY } from '../../../design/copy.ts';
import { DOC_AI_COPY } from '../../../design/docAiCopy.ts';
import { llmErrorText, llmProviderPreset } from '../../../design/llmCopy.ts';
import { docAskNoticeSeen, isDocSelectionEligible, clipDocSelection, readDocSelection, markDocAskNoticeSeen, docSelectionSendSummary, buildDocSelectionPrompt, type DocAskAction, type DocSelectionInput, type DocSelectionLine } from '../../../domain/docs/ai/selectionAsk.ts';
import type { LlmConfig } from '../../../domain/ai/llmConfig.ts';
import type { RelatedCandidate } from '@note/core';
import { findRelatedMatches, type RelatedMatch } from '../../../domain/notes/related.ts';
import { readActiveLlmConfig } from '../../../domain/prefs/llmPrefs.ts';
import { useLlmTaskReady } from '../../../hooks/useLlm.ts';
import { IconClose, IconSparkles } from '../../icons/Icon.tsx';

interface Props {
  docId: string;
  title: string;
  selection: string;
  /** 本机笔记候选池（已剔除已删除）：找相关卡片只在本机召回，不再发一次请求 */
  candidates: readonly RelatedCandidate[];
  onClose: () => void;
  onOpenNote: (id: string) => void;
}

const ACTIONS: readonly DocAskAction[] = ['explain', 'reflect', 'related'];

function actionLabel(action: DocAskAction): string {
  if (action === 'reflect') return DOC_AI_COPY.docAskReflect;
  if (action === 'related') return DOC_AI_COPY.docAskRelated;
  return DOC_AI_COPY.docAskExplain;
}

function cardPreview(content: string): string {
  const flat = content.replace(/\s+/g, ' ').trim();
  return flat.length > 42 ? `${flat.slice(0, 42)}…` : flat;
}

export function DocAskDrawer({ docId, title, selection, candidates, onClose, onOpenNote }: Props) {
  const ready = useLlmTaskReady('doc.selection');
  const eligible = isDocSelectionEligible(selection);
  const [action, setAction] = useState<DocAskAction | null>(null);
  const [result, setResult] = useState<DocSelectionLine | null>(null);
  const [busy, setBusy] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [silenced, setSilenced] = useState(false);
  const [notice, setNotice] = useState<LlmConfig | null>(null);
  const seq = useRef(0);

  const inputFor = useCallback(
    (a: DocAskAction): DocSelectionInput => ({ docId, title, selection, action: a }),
    [docId, title, selection],
  );

  // 关闭：丢弃在途结果并通知父级卸载
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      seq.current += 1;
    };
  }, [onClose]);

  const run = useCallback(
    async (config: LlmConfig, a: DocAskAction) => {
      const my = (seq.current += 1);
      setBusy(true);
      setStopped(false);
      setError(null);
      setSilenced(false);
      const res = await requestDocSelection(config, inputFor(a));
      if (my !== seq.current) return;
      setBusy(false);
      if (res.status === 'ok') setResult(res.annotation);
      else if (res.status === 'silence') {
        setResult(null);
        setSilenced(true);
      } else {
        setError(llmErrorText(res.code));
      }
    },
    [inputFor],
  );

  const stop = () => {
    if (!busy) return;
    seq.current += 1;
    setBusy(false);
    setStopped(true);
    setError(null);
  };

  const pickAction = (a: DocAskAction) => {
    if (busy) return;
    seq.current += 1;
    setAction(a);
    setStopped(false);
    setError(null);
    setSilenced(false);
    setNotice(null);
    const cached = readDocSelection(inputFor(a));
    if (cached) {
      setResult(cached);
      return;
    }
    setResult(null);
    if (!eligible) return;
    const config = readActiveLlmConfig();
    if (!config) {
      setError(llmErrorText('off'));
      return;
    }
    if (!docAskNoticeSeen()) {
      setNotice(config);
      return;
    }
    void run(config, a);
  };

  const confirmNotice = () => {
    if (!notice || !action || busy) return;
    const config = notice;
    markDocAskNoticeSeen();
    setNotice(null);
    void run(config, action);
  };

  const retry = () => {
    if (!action || busy) return;
    // 停止等待后后台可能已写回本机缓存：重试优先直接展示，不重复请求
    const cached = readDocSelection(inputFor(action));
    if (stopped && cached) {
      setResult(cached);
      setSilenced(false);
      setStopped(false);
      setError(null);
      return;
    }
    const config = readActiveLlmConfig();
    if (!config) {
      setError(llmErrorText('off'));
      return;
    }
    void run(config, action);
  };

  const related = useMemo<RelatedMatch[]>(() => {
    if (action !== 'related' || !result?.keywords) return [];
    const query = `${result.keywords.join(' ')} ${selection}`;
    return findRelatedMatches({ id: '__doc-selection__', content: query, createdAt: 0 }, candidates, { limit: 3 });
  }, [action, result, selection, candidates]);

  const sentPreview = useMemo(() => (action ? buildDocSelectionPrompt(inputFor(action)) : null), [action, inputFor]);

  if (!ready) return null;

  const summary = action ? docSelectionSendSummary(inputFor(action)) : null;

  return (
    <aside className="doc-ask-drawer" role="dialog" aria-label={DOC_AI_COPY.docAskDrawerLabel}>
      <div className="doc-ask-head">
        <h2 className="doc-ask-title">{DOC_AI_COPY.docAskDrawerLabel}</h2>
        <button type="button" className="doc-ask-close" aria-label={DOC_AI_COPY.docAskClose} onClick={onClose}>
          <IconClose size={14} />
        </button>
      </div>
      <blockquote className="doc-ask-quote">{clipDocSelection(selection, 140)}</blockquote>
      {action === null ? <p className="doc-ask-hint">{DOC_AI_COPY.docAskPickHint}</p> : null}
      <div className="doc-ask-actions" role="group" aria-label={DOC_AI_COPY.docAskDrawerLabel}>
        {ACTIONS.map((a) => (
          <button
            key={a}
            type="button"
            className={`doc-ask-action${action === a ? ' is-active' : ''}`}
            aria-pressed={action === a}
            onClick={() => pickAction(a)}
          >
            {actionLabel(a)}
          </button>
        ))}
      </div>
      {busy ? (
        <p className="doc-ask-status" role="status">
          {DOC_AI_COPY.docAskBusy}
          <button type="button" className="btn btn-text btn-sm" onClick={stop}>
            {COPY.llmStop}
          </button>
        </p>
      ) : stopped ? (
        <p className="doc-ask-status" role="status" aria-live="polite">
          <span>{COPY.llmStopped}</span>
          <button type="button" className="btn btn-text btn-sm" onClick={retry}>
            {DOC_AI_COPY.docAskRetry}
          </button>
        </p>
      ) : null}
      {error ? (
        <div className="doc-ask-error" role="status" aria-live="polite">
          <span>{error}</span>
          <button type="button" className="btn btn-line btn-sm" onClick={retry}>
            {DOC_AI_COPY.docAskRetry}
          </button>
        </div>
      ) : null}
      {silenced ? <p className="doc-ask-silence">{DOC_AI_COPY.docAskSilence}</p> : null}
      {notice && action && summary ? (
        <div className="doc-ask-preview">
          <p className="doc-ask-preview-title">
            {DOC_AI_COPY.docAskPreviewTitle(llmProviderPreset(notice.provider).label, notice.model, actionLabel(action))}
          </p>
          <p className="doc-ask-preview-body">{DOC_AI_COPY.docAskPreviewBody(summary.chars)}</p>
          <div className="doc-ask-preview-actions">
            <button type="button" className="btn btn-line btn-sm" onClick={confirmNotice}>
              {DOC_AI_COPY.docAskPreviewSend}
            </button>
            <button type="button" className="btn btn-text btn-sm" onClick={() => setNotice(null)}>
              {DOC_AI_COPY.docAskPreviewCancel}
            </button>
          </div>
        </div>
      ) : null}
      {result && action && !notice ? (
        <div className="doc-ask-result">
          <div className="doc-ask-meta">
            <span className="doc-ask-badge">
              <IconSparkles size={11} />
              {DOC_AI_COPY.docAskBadge}
            </span>
            <span className="doc-ask-model">{result.model ?? DOC_AI_COPY.docAskModelUnknown}</span>
          </div>
          {action === 'related' && result.keywords ? (
            <div className="doc-ask-keywords">
              {result.keywords.map((word) => (
                <span key={word} className="doc-ask-keyword">
                  {word}
                </span>
              ))}
            </div>
          ) : null}
          <p className="doc-ask-text">{result.text}</p>
          {action === 'related' ? (
            <div className="doc-ask-related">
              <span className="doc-ask-related-label">{DOC_AI_COPY.docAskRelatedTitle}</span>
              {related.length === 0 ? (
                <p className="doc-ask-related-empty">{DOC_AI_COPY.docAskRelatedEmpty}</p>
              ) : (
                related.map((match) => (
                  <button
                    key={match.id}
                    type="button"
                    className="doc-ask-related-item"
                    aria-label={`${DOC_AI_COPY.docAskOpenNote}：${cardPreview(match.content)}`}
                    onClick={() => onOpenNote(match.id)}
                  >
                    <span className="doc-ask-related-text">{cardPreview(match.content)}</span>
                    <span className="doc-ask-related-pct">{match.percent}%</span>
                  </button>
                ))
              )}
            </div>
          ) : null}
        </div>
      ) : null}
      {sentPreview ? (
        <details className="doc-ask-sent">
          <summary>{DOC_AI_COPY.docAskSentToggle}</summary>
          <pre className="doc-ask-sent-body">{sentPreview.user}</pre>
        </details>
      ) : null}
    </aside>
  );
}