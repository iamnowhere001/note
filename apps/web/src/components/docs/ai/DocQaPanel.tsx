/** 文档问答（M104-07）：阅读页文末「问问这篇文档」输入框 + 2 个建议问句 chips。
 *  - 只在 doc.qa 就绪时由宿主渲染；本机切块召回 top 3 再问模型，v1 不缓存回答、不写文档；
 *  - 答案按 [§ 标题] 拆成可点引用 chip，点击滚动到正文对应小节；依据不足显示固定句；答案下注实际检索段数。 */
import { useCallback, useMemo, useRef, useState } from 'react';
import { requestDocQa } from '../../../api/llm.ts';
import { COPY } from '../../../design/copy.ts';
import { DOC_AI_COPY, DOC_QA_COPY } from '../../../design/docAiCopy.ts';
import { llmErrorText, llmProviderPreset } from '../../../design/llmCopy.ts';
import type { LlmConfig } from '../../../domain/ai/llmConfig.ts';
import { CHUNK_HEADING_BODY, CHUNK_HEADING_START, chunkBaseHeading, pickTopChunks, splitDocChunks, suggestDocQuestions, type DocChunk } from '../../../domain/docs/ai/docChunks.ts';
import {
  docQaAnswerSegments,
  docQaSendSummary,
  toQaChunks,
  DOC_QA_REFUSAL,
  type DocQaInput,
  type DocQaValue,
} from '../../../domain/docs/ai/docQa.ts';
import { docAskNoticeSeen, markDocAskNoticeSeen } from '../../../domain/docs/ai/selectionAsk.ts';
import { readActiveLlmConfig } from '../../../domain/prefs/llmPrefs.ts';
import { useLlmTaskReady } from '../../../hooks/useLlm.ts';
import { IconSparkles } from '../../icons/Icon.tsx';

interface Props {
  title: string;
  content: string;
}

interface Asked {
  question: string;
  chunks: DocChunk[];
}

/** 引用 chip 点击：把正文滚动到对应小节并短暂高亮；「开头 / 正文」与续块（续N）兜底到正文首尾或同名标题 */
function scrollToHeading(label: string): void {
  const article = document.querySelector<HTMLElement>('.docs-paper');
  if (!article) return;
  const base = chunkBaseHeading(label);
  let target: HTMLElement | null = null;
  if (base === CHUNK_HEADING_START) target = article;
  else if (base === CHUNK_HEADING_BODY) target = (article.lastElementChild as HTMLElement | null) ?? article;
  else {
    for (const el of article.querySelectorAll<HTMLElement>('.docs-heading')) {
      if ((el.textContent ?? '').trim() === base) {
        target = el;
        break;
      }
    }
  }
  const hit = target ?? article;
  hit.scrollIntoView({ behavior: 'smooth', block: 'start' });
  window.requestAnimationFrame(() => {
    hit.classList.add('doc-qa-flash');
    window.setTimeout(() => hit.classList.remove('doc-qa-flash'), 1200);
  });
}

export function DocQaPanel({ title, content }: Props) {
  const ready = useLlmTaskReady('doc.qa');
  const chunks = useMemo(() => splitDocChunks(content), [content]);
  const suggestions = useMemo(() => (chunks.length === 0 ? null : suggestDocQuestions(chunks)), [chunks]);
  const [text, setText] = useState('');
  const [asked, setAsked] = useState<Asked | null>(null);
  const [result, setResult] = useState<DocQaValue | null>(null);
  const [silenced, setSilenced] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ config: LlmConfig; input: DocQaInput } | null>(null);
  const seq = useRef(0);

  const run = useCallback(async (config: LlmConfig, input: DocQaInput, question: string, picked: DocChunk[]) => {
    const my = (seq.current += 1);
    setBusy(true);
    setStopped(false);
    setError(null);
    setSilenced(false);
    setResult(null);
    setAsked({ question, chunks: picked });
    const res = await requestDocQa(config, input);
    if (my !== seq.current) return;
    setBusy(false);
    if (res.status === 'ok') setResult(res.annotation);
    else if (res.status === 'silence') setSilenced(true);
    else setError(llmErrorText(res.code));
  }, []);

  const stop = () => {
    if (!busy) return;
    seq.current += 1;
    setBusy(false);
    setStopped(true);
    setError(null);
  };

  const ask = useCallback(
    (raw: string) => {
      if (busy) return;
      setStopped(false);
      const question = raw.trim();
      if (question.length === 0 || chunks.length === 0) return;
      const picked = pickTopChunks(chunks, question);
      const input: DocQaInput = { title, question, chunks: toQaChunks(picked) };
      const config = readActiveLlmConfig();
      if (!config) {
        setError(llmErrorText('off'));
        return;
      }
      setError(null);
      setNotice(null);
      if (!docAskNoticeSeen()) {
        setNotice({ config, input });
        return;
      }
      void run(config, input, question, picked);
    },
    [busy, chunks, title, run],
  );

  const confirmNotice = () => {
    if (!notice || busy) return;
    setStopped(false);
    markDocAskNoticeSeen();
    setNotice(null);
    void run(notice.config, notice.input, notice.input.question, pickTopChunks(chunks, notice.input.question));
  };

  const retry = () => {
    if (busy || !asked) return;
    const config = readActiveLlmConfig();
    if (!config) {
      setError(llmErrorText('off'));
      return;
    }
    void run(config, { title, question: asked.question, chunks: toQaChunks(asked.chunks) }, asked.question, asked.chunks);
  };

  if (!ready) return null;

  const segments = result && asked ? docQaAnswerSegments(result.answer, toQaChunks(asked.chunks)) : [];
  const noticeSummary = notice ? docQaSendSummary(notice.input) : null;

  return (
    <section className="doc-qa" aria-label={DOC_QA_COPY.heading}>
      <h2 className="doc-qa-title">{DOC_QA_COPY.heading}</h2>
      {suggestions === null ? (
        <p className="doc-qa-empty">{DOC_QA_COPY.empty}</p>
      ) : (
        <>
          <div className="doc-qa-suggest" role="group" aria-label={DOC_QA_COPY.heading}>
            {suggestions.map((q) => (
              <button key={q} type="button" className="doc-qa-chip" disabled={busy} onClick={() => ask(q)}>
                {q}
              </button>
            ))}
          </div>
          <form
            className="doc-qa-form"
            onSubmit={(e) => {
              e.preventDefault();
              ask(text);
            }}
          >
            <input
              type="text"
              className="doc-qa-input"
              value={text}
              aria-label={DOC_QA_COPY.inputLabel}
              placeholder={DOC_QA_COPY.placeholder}
              onChange={(e) => setText(e.target.value)}
            />
            <button type="submit" className="btn btn-line btn-sm doc-qa-submit" disabled={busy || text.trim().length === 0}>
              {DOC_QA_COPY.ask}
            </button>
          </form>
          {busy ? (
            <p className="doc-qa-status" role="status">
              {DOC_QA_COPY.busy}
              <button type="button" className="btn btn-text btn-sm" onClick={stop}>
                {COPY.llmStop}
              </button>
            </p>
          ) : stopped ? (
            <p className="doc-qa-status" role="status" aria-live="polite">
              <span>{COPY.llmStopped}</span>
              <button type="button" className="btn btn-text btn-sm" onClick={retry}>
                {DOC_QA_COPY.retry}
              </button>
            </p>
          ) : null}
          {error ? (
            <div className="doc-ask-error" role="status" aria-live="polite">
              <span>{error}</span>
              <button type="button" className="btn btn-line btn-sm" onClick={retry}>
                {DOC_QA_COPY.retry}
              </button>
            </div>
          ) : null}
          {notice && noticeSummary ? (
            <div className="doc-ask-preview">
              <p className="doc-ask-preview-title">
                {DOC_QA_COPY.previewTitle(llmProviderPreset(notice.config.provider).label, notice.config.model)}
              </p>
              <p className="doc-ask-preview-body">{DOC_QA_COPY.previewBody(noticeSummary.count, noticeSummary.chars)}</p>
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
          {silenced && asked && !notice ? <p className="doc-qa-silence">{DOC_QA_REFUSAL}</p> : null}
          {result && asked && !notice ? (
            <div className="doc-qa-answer">
              <div className="doc-ask-meta">
                <span className="doc-ask-badge">
                  <IconSparkles size={11} />
                  {DOC_AI_COPY.docAskBadge}
                </span>
                <span className="doc-ask-model">{result.model ?? DOC_AI_COPY.docAskModelUnknown}</span>
              </div>
              <p className="doc-qa-text">
                {segments.map((seg, i) =>
                  seg.kind === 'text' ? (
                    <span key={i}>{seg.text}</span>
                  ) : (
                    <button
                      key={i}
                      type="button"
                      className="doc-qa-ref"
                      aria-label={DOC_QA_COPY.refJump(seg.heading)}
                      onClick={() => scrollToHeading(seg.heading)}
                    >
                      § {seg.heading}
                    </button>
                  ),
                )}
              </p>
              <p className="doc-qa-basis">{DOC_QA_COPY.basis(asked.chunks.length)}</p>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}