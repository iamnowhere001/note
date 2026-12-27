/** 文档要点·旁注抽屉（M104-07）：文档页「⋯」→「用 AI 提炼要点」；桌面右侧、移动端底部半屏。
 *  - 只在 doc.digest 就绪时渲染；点击即读本机缓存（note.doc.ai.v1.*.digest），未命中按「首次发送预览 → 发送」自动请求；
 *  - 只读：不写文档、不改正文；3–5 条要点按列表展示（非 JSON）；沉默 / 失败行内呈现，不弹 Toast。 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { requestDocDigest } from '../../../api/llm.ts';
import { COPY } from '../../../design/copy.ts';
import { DOC_AI_COPY, DOC_DIGEST_COPY, DOC_DIGEST_INSERT_COPY } from '../../../design/docAiCopy.ts';
import { llmErrorText, llmProviderPreset } from '../../../design/llmCopy.ts';
import type { LlmConfig } from '../../../domain/ai/llmConfig.ts';
import {
  buildDocDigestPrompt,
  docDigestNoticeSeen,
  docDigestSendChars,
  digestInsertMarkdown,
  readDocDigest,
  type DocDigestInput,
  type DocDigestValue,
} from '../../../domain/docs/ai/digest.ts';
import { markDocAskNoticeSeen } from '../../../domain/docs/ai/selectionAsk.ts';
import { readActiveLlmConfig } from '../../../domain/prefs/llmPrefs.ts';
import { useLlmTaskReady } from '../../../hooks/useLlm.ts';
import { IconClose, IconSparkles } from '../../icons/Icon.tsx';

interface Props {
  docId: string;
  title: string;
  content: string;
  onClose: () => void;
  /** 要点插入到文末（M104-08）：确认预览后交给文档页进入编辑态追加；不传则不渲染入口 */
  onInsert?: (markdown: string) => void;
}

export function DocDigestDrawer({ docId, title, content, onClose, onInsert }: Props) {
  const ready = useLlmTaskReady('doc.digest');
  const input = useMemo<DocDigestInput>(() => ({ docId, title, content }), [docId, title, content]);
  const empty = content.trim().length === 0;
  const [value, setValue] = useState<DocDigestValue | null>(() => (empty ? null : readDocDigest(input)));
  const [busy, setBusy] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [silenced, setSilenced] = useState(false);
  const [insertOpen, setInsertOpen] = useState(false);
  const [notice, setNotice] = useState<LlmConfig | null>(null);
  const seq = useRef(0);
  const started = useRef(false);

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
    async (config: LlmConfig) => {
      const my = (seq.current += 1);
      setBusy(true);
      setStopped(false);
      setError(null);
      setSilenced(false);
      setInsertOpen(false);
      const res = await requestDocDigest(config, input);
      if (my !== seq.current) return;
      setBusy(false);
      if (res.status === 'ok') setValue(res.annotation);
      else if (res.status === 'silence') {
        setValue(null);
        setSilenced(true);
      } else {
        setError(llmErrorText(res.code));
      }
    },
    [input],
  );

  // 打开即尝试：有缓存直接展示；否则检查配置与首次发送预览
  useEffect(() => {
    if (started.current || empty || value) return;
    started.current = true;
    const config = readActiveLlmConfig();
    if (!config) {
      setError(llmErrorText('off'));
      return;
    }
    if (!docDigestNoticeSeen()) {
      setNotice(config);
      return;
    }
    void run(config);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const confirmNotice = () => {
    if (!notice || busy) return;
    const config = notice;
    markDocAskNoticeSeen();
    setNotice(null);
    void run(config);
  };

  const stop = () => {
    if (!busy) return;
    seq.current += 1;
    setBusy(false);
    setStopped(true);
    setError(null);
  };

  const retry = () => {
    if (busy) return;
    // 停止等待后后台可能已写回本机缓存：重试优先直接展示，不重复请求
    const cached = readDocDigest(input);
    if (stopped && cached) {
      setValue(cached);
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
    void run(config);
  };

  const sentPreview = useMemo(() => (empty ? null : buildDocDigestPrompt(input)), [empty, input]);
  const insertMarkdown = useMemo(() => (value && !notice ? digestInsertMarkdown(value.points) : ''), [value, notice]);
  const confirmInsert = () => {
    if (!onInsert || insertMarkdown.length === 0) return;
    setInsertOpen(false);
    onInsert(insertMarkdown);
  };

  if (!ready) return null;

  return (
    <aside className="doc-ask-drawer" role="dialog" aria-label={DOC_DIGEST_COPY.drawerLabel}>
      <div className="doc-ask-head">
        <h2 className="doc-ask-title">{DOC_DIGEST_COPY.drawerLabel}</h2>
        <button type="button" className="doc-ask-close" aria-label={DOC_AI_COPY.docAskClose} onClick={onClose}>
          <IconClose size={14} />
        </button>
      </div>
      {empty ? <p className="doc-ask-hint">{DOC_DIGEST_COPY.empty}</p> : null}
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
      {notice && !empty ? (
        <div className="doc-ask-preview">
          <p className="doc-ask-preview-title">
            {DOC_DIGEST_COPY.previewTitle(llmProviderPreset(notice.provider).label, notice.model)}
          </p>
          <p className="doc-ask-preview-body">{DOC_DIGEST_COPY.previewBody(docDigestSendChars(input))}</p>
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
      {value && !notice ? (
        <div className="doc-ask-result">
          <div className="doc-ask-meta">
            <span className="doc-ask-badge">
              <IconSparkles size={11} />
              {DOC_AI_COPY.docAskBadge}
            </span>
            <span className="doc-ask-model">{value.model ?? DOC_AI_COPY.docAskModelUnknown}</span>
          </div>
          <ol className="doc-ask-points">
            {value.points.map((point) => (
              <li key={point} className="doc-ask-point">
                {point}
              </li>
            ))}
          </ol>
          {onInsert ? (
            <div className="doc-ask-insert">
              {insertOpen ? (
                <>
                  <p className="doc-ask-insert-title">{DOC_DIGEST_INSERT_COPY.previewTitle}</p>
                  <pre className="doc-ask-insert-body">{insertMarkdown}</pre>
                  <div className="doc-ask-insert-actions">
                    <button type="button" className="btn btn-line btn-sm" onClick={confirmInsert}>
                      {DOC_DIGEST_INSERT_COPY.confirm}
                    </button>
                    <button type="button" className="btn btn-text btn-sm" onClick={() => setInsertOpen(false)}>
                      {DOC_DIGEST_INSERT_COPY.cancel}
                    </button>
                  </div>
                </>
              ) : (
                <button type="button" className="btn btn-line btn-sm" onClick={() => setInsertOpen(true)}>
                  {DOC_DIGEST_INSERT_COPY.action}
                </button>
              )}
            </div>
          ) : null}
        </div>
      ) : null}
      {sentPreview ? (
        <details className="doc-ask-sent">
          <summary>{DOC_DIGEST_COPY.sentToggle}</summary>
          <pre className="doc-ask-sent-body">{sentPreview.user}</pre>
        </details>
      ) : null}
    </aside>
  );
}