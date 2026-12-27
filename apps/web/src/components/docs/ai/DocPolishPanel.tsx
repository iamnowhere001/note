/** 选区润色 / 改写浮层（M104-08，ADR-0058）：首次发送预览 → 请求 → 原文 / 新文 diff → 替换 / 放弃 / 重新生成。
 *  - 只有点「替换」（或 ⌘↵）才写文档：走 ProseMirror 事务，进撤销栈可 ⌘Z；Esc / 放弃 / 关闭不改正文、不写缓存。 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import type { EditorView } from '@milkdown/kit/prose/view';
import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { requestDocPolish } from '../../../api/llm.ts';
import { COPY } from '../../../design/copy.ts';
import { DOC_AI_COPY, DOC_POLISH_COPY } from '../../../design/docAiCopy.ts';
import { llmErrorText, llmProviderPreset } from '../../../design/llmCopy.ts';
import type { LlmConfig } from '../../../domain/ai/llmConfig.ts';
import { diffLines, diffText } from '../../../domain/docs/ai/diff.ts';
import {
  buildDocPolishPrompt,
  polishActionLabel,
  polishSendChars,
  type DocPolishInput,
} from '../../../domain/docs/ai/polish.ts';
import { docAskNoticeSeen, markDocAskNoticeSeen } from '../../../domain/docs/ai/selectionAsk.ts';
import { readActiveLlmConfig } from '../../../domain/prefs/llmPrefs.ts';
import { IconClose, IconSparkles } from '../../icons/Icon.tsx';
import type { PolishRequest } from './usePolishLayer.tsx';

interface Props {
  view: EditorView | null;
  title: string;
  request: PolishRequest;
  onClose: () => void;
}

/** 用改写结果替换选区：多行按硬换行拼成行内节点；事务入撤销栈（⌘Z 可撤） */
function replaceSelection(view: EditorView, from: number, to: number, text: string): boolean {
  try {
    const { state } = view;
    if (to > state.doc.content.size || from > to) return false;
    const hardBreak = state.schema.nodes.hard_break;
    const nodes: ProseNode[] = [];
    text.split('\n').forEach((line, i) => {
      if (i > 0 && hardBreak) nodes.push(hardBreak.create());
      if (line.length > 0) nodes.push(state.schema.text(line));
    });
    view.dispatch(state.tr.replaceWith(from, to, nodes).scrollIntoView());
    view.focus();
    return true;
  } catch {
    return false;
  }
}

function DiffView({ original, next }: { original: string; next: string }) {
  const diff = useMemo(() => diffText(original, next), [original, next]);
  if (diff.mode === 'line') {
    return (
      <div className="doc-polish-diff is-lines" aria-label={DOC_POLISH_COPY.diffLabel}>
        {diffLines(diff.ops).map((line, i) => (
          <div key={i} className={`doc-polish-line is-${line.kind}`}>
            <span className="doc-polish-mark" aria-hidden="true">
              {line.kind === 'add' ? '+' : line.kind === 'del' ? '−' : ' '}
            </span>
            <span className="doc-polish-line-text">{line.text.length > 0 ? line.text : '\u00a0'}</span>
          </div>
        ))}
      </div>
    );
  }
  return (
    <p className="doc-polish-diff is-inline" aria-label={DOC_POLISH_COPY.diffLabel}>
      {diff.ops.map((op, i) =>
        op.kind === 'eq' ? (
          <span key={i}>{op.text}</span>
        ) : (
          <span key={i} className={op.kind === 'add' ? 'doc-polish-add' : 'doc-polish-del'}>
            {op.text}
          </span>
        ),
      )}
    </p>
  );
}

export function DocPolishPanel({ view, title, request, onClose }: Props) {
  const input = useMemo<DocPolishInput>(
    () => ({ title, selection: request.original, action: request.action }),
    [title, request.original, request.action],
  );
  const actionLabel = polishActionLabel(request.action);
  const [value, setValue] = useState<{ text: string; model: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<LlmConfig | null>(null);
  const [style, setStyle] = useState<CSSProperties>(() => ({
    left: Math.max(12, request.anchor.left - 16),
    top: request.anchor.bottom + 12,
  }));
  const [tick, setTick] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);
  const seq = useRef(0);
  const started = useRef(false);
  const replaceRef = useRef<() => void>(() => {});
  const prompt = useMemo(() => buildDocPolishPrompt(input), [input]);

  const run = useCallback(
    async (config: LlmConfig) => {
      const my = (seq.current += 1);
      setBusy(true);
      setStopped(false);
      setError(null);
      const res = await requestDocPolish(config, input);
      if (my !== seq.current) return;
      setBusy(false);
      if (res.status === 'ok') setValue({ text: res.annotation.text, model: res.annotation.model ?? null });
      else setError(llmErrorText(res.code));
    },
    [input],
  );

  // 打开即尝试：未看过首次预览就先摆预览（每设备一次），之后直接发
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const config = readActiveLlmConfig();
    if (!config) {
      setError(llmErrorText('off'));
      return;
    }
    if (!docAskNoticeSeen()) {
      setNotice(config);
      return;
    }
    void run(config);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stop = useCallback(() => {
    if (!busy) return;
    seq.current += 1;
    setBusy(false);
    setStopped(true);
    setError(null);
  }, [busy]);

  const retry = useCallback(() => {
    if (busy) return;
    const config = readActiveLlmConfig();
    if (!config) {
      setError(llmErrorText('off'));
      return;
    }
    setValue(null);
    setStopped(false);
    void run(config);
  }, [busy, run]);

  const confirmNotice = () => {
    if (!notice || busy) return;
    const config = notice;
    markDocAskNoticeSeen();
    setNotice(null);
    void run(config);
  };

  const replaceValue = useCallback(() => {
    if (!view || !value || busy || notice) return;
    if (replaceSelection(view, request.from, request.to, value.text)) onClose();
    else setError(DOC_POLISH_COPY.replaceFailed);
  }, [view, value, busy, notice, request.from, request.to, onClose]);
  replaceRef.current = replaceValue;

  // Esc 放弃 / ⌘↵ 替换（捕获阶段，先于编辑器键盘处理）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        e.stopPropagation();
        replaceRef.current();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      seq.current += 1;
    };
  }, [onClose]);

  // 视口变化（旋转 / 缩放）时重新夹取位置
  useEffect(() => {
    const onResize = () => setTick((v) => v + 1);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // 定位：优先放选区下方，放不下放上方，水平夹在视口内
  useLayoutEffect(() => {
    const el = panelRef.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const edge = 12;
    const left = Math.min(Math.max(edge, request.anchor.left - 16), Math.max(edge, window.innerWidth - width - edge));
    let top = request.anchor.bottom + 12;
    if (top + height > window.innerHeight - edge) {
      const above = request.anchor.bottom - height - 24;
      top = above >= edge ? above : Math.max(edge, window.innerHeight - height - edge);
    }
    setStyle((prev) => (prev.left === left && prev.top === top ? prev : { left, top }));
  }, [request.anchor.left, request.anchor.bottom, value, notice, error, tick]);

  return createPortal(
    <div
      ref={panelRef}
      className="doc-polish-panel pop-in"
      role="dialog"
      aria-label={DOC_POLISH_COPY.menuLabel}
      style={style}
    >
      <div className="doc-polish-head">
        <span className="doc-polish-title">
          <IconSparkles size={13} className="doc-polish-glyph" />
          {DOC_POLISH_COPY.badge}
          <span className="doc-polish-action">{actionLabel}</span>
        </span>
        <button type="button" className="doc-ask-close" aria-label={DOC_AI_COPY.docAskClose} onClick={onClose}>
          <IconClose size={14} />
        </button>
      </div>
      {busy ? (
        <>
          <div className="doc-polish-loading" role="status">
            <span className="doc-polish-spinner" aria-hidden="true" />
            <span>{DOC_POLISH_COPY.busy}</span>
            <button type="button" className="btn btn-text btn-sm" onClick={stop}>
              {COPY.llmStop}
            </button>
          </div>
          <p className="doc-polish-hint">{DOC_POLISH_COPY.busyHint}</p>
        </>
      ) : stopped ? (
        <div className="doc-ask-status" role="status" aria-live="polite">
          <span>{COPY.llmStopped}</span>
          <button type="button" className="btn btn-text btn-sm" onClick={retry}>
            {DOC_POLISH_COPY.retry}
          </button>
        </div>
      ) : null}
      {error ? (
        <div className="doc-polish-error" role="status" aria-live="polite">
          <span>{error}</span>
          <button type="button" className="btn btn-line btn-sm" onClick={retry}>
            {DOC_POLISH_COPY.retry}
          </button>
        </div>
      ) : null}
      {notice ? (
        <div className="doc-ask-preview doc-polish-preview">
          <p className="doc-ask-preview-title">
            {DOC_POLISH_COPY.previewTitle(llmProviderPreset(notice.provider).label, notice.model, actionLabel)}
          </p>
          <p className="doc-ask-preview-body">{DOC_POLISH_COPY.previewBody(polishSendChars(input))}</p>
          <div className="doc-ask-preview-actions">
            <button type="button" className="btn btn-line btn-sm" onClick={confirmNotice}>
              {DOC_AI_COPY.docAskPreviewSend}
            </button>
            <button type="button" className="btn btn-text btn-sm" onClick={onClose}>
              {DOC_AI_COPY.docAskPreviewCancel}
            </button>
          </div>
        </div>
      ) : null}
      {value && !notice ? (
        <div className="doc-polish-result">
          <p className="doc-polish-diff-label">{DOC_POLISH_COPY.diffLabel}</p>
          <DiffView original={request.original} next={value.text} />
          <div className="doc-polish-actions">
            <button type="button" className="btn btn-primary btn-sm doc-polish-replace" onClick={replaceValue}>
              {DOC_POLISH_COPY.replace}
              <span className="kbd doc-polish-kbd">⌘↵</span>
            </button>
            <button type="button" className="btn btn-line btn-sm" onClick={retry}>
              {DOC_POLISH_COPY.regenerate}
            </button>
            <button type="button" className="btn btn-text btn-sm doc-polish-discard" onClick={onClose}>
              {DOC_POLISH_COPY.discard}
              <span className="kbd doc-polish-kbd">Esc</span>
            </button>
          </div>
          <p className="doc-polish-model">{value.model ?? DOC_AI_COPY.docAskModelUnknown}</p>
        </div>
      ) : null}
      <details className="doc-ask-sent doc-polish-sent">
        <summary>{DOC_AI_COPY.docAskSentToggle}</summary>
        <pre className="doc-ask-sent-body">{prompt.user}</pre>
      </details>
    </div>,
    document.body,
  );
}