/**
 * 页边朱批：批注共享组件（ADR-0033 / M54-02）。
 * - 同一位置兼容「本机提示」与「大模型批注」：有批注且未切回本机时显示批注，可随时看本机提示/回到批注。
 * - 关闭总开关（useLlmReady 为假）时不读缓存、不显示任何大模型批注（修 G1）。
 * - 首次点击先出「发送预览」（每设备一次）；沉默不报错；失败行内提示 + 再试一次；无成功 Toast。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { requestAnnotation } from '../api/llm.ts';
import {
  annotationNoticeSeen,
  annotationSendSummary,
  isAnnotationEligible,
  markAnnotationNoticeSeen,
  readAnnotation,
  removeAnnotation,
  type AnnotationInput,
  type AnnotationLine,
} from '../domain/ai/annotation.ts';
import type { LlmConfig } from '../domain/ai/llmConfig.ts';
import { readActiveLlmConfig } from '../domain/prefs/llmPrefs.ts';
import type { GuideLine } from '../domain/walk/guide.ts';
import { useLlmReady } from '../hooks/useLlm.ts';
import {
  annotAboutMeta,
  annotPreviewBody,
  annotPreviewTitle,
} from '../design/annotationCopy.ts';
import { COPY } from '../design/copy.ts';
import { llmErrorText, llmProviderPreset } from '../design/llmCopy.ts';
import { IconSparkles } from './Icon.tsx';
import { useMenuPopover } from './ui/useMenuPopover.ts';
import '../styles/annotation.css';

const ABOUT_WIDTH = 288;
const ABOUT_HEIGHT = 232;

export interface AnnotationNoteProps {
  input: AnnotationInput;
  /** 本机提示（无批注时展示；为空时只显示批注入口） */
  localLines?: readonly GuideLine[];
  /** 容器 aria-label（如「沿途一问」） */
  label: string;
  className?: string;
  /** 当前时间戳（关于批注相对时间用；测试可注入） */
  now?: number;
  /** 从卡片菜单/回顾入口展开时：打开即发起一次（首次仍先出预览；已有缓存只展示） */
  autoAsk?: boolean;
  /** 提供时在底部显示「收起」（卡片/回顾可收起；漫步不传） */
  onCollapse?: () => void;
}

export function AnnotationNote({ input, localLines = [], label, className = '', now, autoAsk = false, onCollapse }: AnnotationNoteProps) {
  const llmReady = useLlmReady();
  const stageKey = `${input.noteId}:${input.content}`;
  const stageKeyRef = useRef(stageKey);
  stageKeyRef.current = stageKey;
  const autoAskedRef = useRef<string | null>(null);
  const prevStageRef = useRef(stageKey);
  const rootRef = useRef<HTMLElement>(null);
  const aboutBtnRef = useRef<HTMLButtonElement>(null);
  const aboutRef = useRef<HTMLDivElement>(null);

  const [clearedKey, setClearedKey] = useState<string | null>(null);
  const cached = useMemo(
    () => (llmReady && clearedKey !== stageKey ? readAnnotation(input.noteId, input.content) : null),
    [llmReady, clearedKey, stageKey, input.noteId, input.content],
  );
  const [generated, setGenerated] = useState<{ key: string; line: AnnotationLine } | null>(null);
  const [silenceKey, setSilenceKey] = useState<string | null>(null);
  const [localKey, setLocalKey] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<LlmConfig | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);

  // 换卡（同一组件实例复用时）：清掉上一张的临时状态；首次挂载状态本就干净，不重跑（避免 StrictMode 清掉入口自动预览）
  useEffect(() => {
    if (prevStageRef.current === stageKey) return;
    prevStageRef.current = stageKey;
    setGenerated(null);
    setSilenceKey(null);
    setLocalKey(null);
    setClearedKey(null);
    setTick(0);
    setBusy(false);
    setError(null);
    setNotice(null);
    setAboutOpen(false);
  }, [stageKey]);

  // 关闭总开关：不显示浮层与预览；已缓存批注由 cached=null 与 displayAnnotation 一并隐藏
  useEffect(() => {
    if (!llmReady) {
      setAboutOpen(false);
      setNotice(null);
    }
  }, [llmReady]);

  const closeAbout = useCallback((returnFocus: boolean) => {
    setAboutOpen(false);
    if (returnFocus) aboutBtnRef.current?.focus();
  }, []);

  const { pos: aboutPos, onKeyDown: aboutKeyDown } = useMenuPopover({
    open: aboutOpen,
    onClose: closeAbout,
    triggerRef: aboutBtnRef,
    menuRef: aboutRef,
    anchor: { width: ABOUT_WIDTH, height: ABOUT_HEIGHT, align: 'end', gap: 6 },
    getInitialItem: (menu) => menu.querySelector<HTMLElement>('button'),
  });

  const showLocal = localKey === stageKey;
  const annotation = llmReady ? (generated?.key === stageKey ? generated.line : cached) : null;
  const displayAnnotation = annotation && !showLocal ? annotation : null;
  const silenced = llmReady && silenceKey === stageKey && !annotation;
  const showPreview = notice !== null && !busy;
  const canAsk = llmReady && isAnnotationEligible(input.content);
  const localLine = localLines.length > 0 ? localLines[tick % localLines.length] : null;

  const runRequest = async (config: LlmConfig, previous: string | null) => {
    if (busy) return;
    const reqKey = stageKey;
    setBusy(true);
    setError(null);
    setLocalKey(null);
    const res = await requestAnnotation(config, { ...input, previousAnnotation: previous });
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
    if (!annotationNoticeSeen()) {
      setNotice(config);
      return;
    }
    void runRequest(config, null);
  };

  // 入口展开即邀请：同一条目只自动发起一次；已有缓存、用户取消预览或清除后都不再自动重发
  useEffect(() => {
    if (!autoAsk || !canAsk || autoAskedRef.current === stageKey) return;
    autoAskedRef.current = stageKey;
    if (annotation || busy || notice) return;
    openAsk();
    // openAsk 每次渲染重建，但只在首次进入该 stageKey 时需要执行
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoAsk, canAsk, stageKey, annotation, busy, notice]);

  const confirmNotice = () => {
    if (!notice || busy) return;
    const config = notice;
    markAnnotationNoticeSeen();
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
    void runRequest(config, annotation ? annotation.text : null);
  };

  const clearOne = () => {
    removeAnnotation(input.noteId, input.content);
    setClearedKey(stageKey);
    setGenerated(null);
    setSilenceKey(null);
    setError(null);
    setAboutOpen(false);
    rootRef.current?.focus();
  };

  const goSettings = () => {
    setAboutOpen(false);
    window.location.hash = '#/settings/smart';
  };

  const annotationText = showPreview
    ? annotPreviewTitle(llmProviderPreset(notice.provider).label, notice.model)
    : busy && !displayAnnotation
      ? COPY.annotBusy
      : silenced
        ? COPY.annotSilence
        : displayAnnotation
          ? displayAnnotation.text
          : localLine?.text ?? '';

  const classes = [
    'annot',
    className,
    displayAnnotation && !showPreview ? 'is-ai' : '',
    silenced && !showPreview ? 'is-silence' : '',
    showPreview ? 'is-preview' : '',
    busy ? 'is-busy' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const nowMs = now ?? Date.now();

  return (
    <aside
      ref={rootRef}
      className={classes}
      aria-label={label}
      aria-busy={busy || undefined}
      tabIndex={-1}
    >
      <span className="annot-rail" aria-hidden="true" />
      <div className="annot-body">
        {showPreview ? (
          <div className="annot-preview">
            <p className="annot-preview-title">{annotationText}</p>
            <p className="annot-preview-body">{annotPreviewBody(annotationSendSummary(input))}</p>
            <div className="annot-actions">
              <button type="button" className="btn btn-line btn-sm" onClick={confirmNotice}>
                {COPY.annotPreviewSend}
              </button>
              <button type="button" className="btn btn-text btn-sm" onClick={() => setNotice(null)}>
                {COPY.annotPreviewCancel}
              </button>
            </div>
          </div>
        ) : annotationText.length > 0 ? (
          <p className="annot-text walk-muse-text" aria-live="polite">
            {annotationText}
          </p>
        ) : null}

        {displayAnnotation && !showPreview ? (
          <div className="annot-meta">
            <button
              ref={aboutBtnRef}
              type="button"
              className="annot-sign is-ai walk-muse-badge"
              aria-haspopup="dialog"
              aria-expanded={aboutOpen}
              aria-label={COPY.annotAboutTitle}
              onClick={() => {
                if (aboutOpen) closeAbout(true);
                else setAboutOpen(true);
              }}
            >
              <IconSparkles size={10} aria-hidden="true" />
              <span>{COPY.annotBadge}</span>
            </button>
            {displayAnnotation.model ? <span className="annot-model">{displayAnnotation.model}</span> : null}
            <span className="annot-actions">
              <button type="button" className="btn btn-text btn-sm annot-action" disabled={busy} onClick={askAgain}>
                {COPY.annotAgain}
              </button>
              {localLines.length > 0 ? (
                <button type="button" className="btn btn-text btn-sm annot-action" onClick={() => setLocalKey(stageKey)}>
                  {COPY.annotShowLocal}
                </button>
              ) : null}
            </span>
          </div>
        ) : null}

        {!displayAnnotation && !showPreview && !silenced && (localLines.length > 0 || canAsk) ? (
          <div className="annot-meta">
            {localLines.length > 0 ? <span className="annot-sign walk-muse-badge">{COPY.walkMuseLocal}</span> : null}
            <span className="annot-actions">
              {localLines.length > 1 ? (
                <button
                  type="button"
                  className="btn btn-text btn-sm annot-action walk-muse-next"
                  onClick={() => setTick((value) => (value + 1) % localLines.length)}
                >
                  {COPY.walkMuseNext}
                </button>
              ) : null}
              {annotation && llmReady ? (
                <button
                  type="button"
                  className="btn btn-text btn-sm annot-action"
                  onClick={() => setLocalKey(null)}
                >
                  {COPY.annotBackAi}
                </button>
              ) : null}
              {canAsk ? (
                <button
                  type="button"
                  className="btn btn-text btn-sm annot-action walk-muse-ai"
                  disabled={busy}
                  onClick={() => void openAsk()}
                >
                  {busy ? COPY.annotBusy : COPY.annotAsk}
                </button>
              ) : null}
            </span>
          </div>
        ) : null}

        {silenced && !showPreview ? (
          <div className="annot-meta">
            <span className="annot-actions">
              {localLines.length > 0 ? (
                <button type="button" className="btn btn-text btn-sm annot-action" onClick={() => setLocalKey(stageKey)}>
                  {COPY.annotShowLocal}
                </button>
              ) : null}
              {canAsk ? (
                <button type="button" className="btn btn-text btn-sm annot-action walk-muse-ai" disabled={busy} onClick={() => void openAsk()}>
                  {COPY.annotAsk}
                </button>
              ) : null}
            </span>
          </div>
        ) : null}

        {error ? (
          <p className="annot-error walk-muse-error" role="status" aria-live="polite">
            <span>{error}</span>
            {llmReady ? (
              <button type="button" className="btn btn-text btn-sm annot-action" disabled={busy} onClick={retry}>
                {COPY.annotRetry}
              </button>
            ) : null}
          </p>
        ) : null}

        {onCollapse ? (
          <div className="annot-foot">
            <button type="button" className="btn btn-text btn-sm annot-action" onClick={onCollapse}>
              {COPY.collapse}
            </button>
          </div>
        ) : null}
      </div>

      {aboutOpen && aboutPos && displayAnnotation
        ? createPortal(
            <div
              ref={aboutRef}
              role="dialog"
              aria-label={COPY.annotAboutTitle}
              className="annot-about pop-in"
              style={{ left: aboutPos.left, top: aboutPos.top, width: ABOUT_WIDTH }}
              onKeyDown={aboutKeyDown}
            >
              <p className="annot-about-title">{COPY.annotAboutTitle}</p>
              <ul className="annot-about-list">
                <li>{COPY.annotAbout1}</li>
                <li>{COPY.annotAbout2}</li>
                <li>{COPY.annotAbout3}</li>
              </ul>
              <p className="annot-about-meta">{annotAboutMeta(displayAnnotation.model, displayAnnotation.at, nowMs)}</p>
              <div className="annot-about-actions">
                <button type="button" className="annot-about-item is-danger" onClick={clearOne}>
                  {COPY.annotClearOne}
                </button>
                <button type="button" className="annot-about-item" onClick={goSettings}>
                  {COPY.annotGoSettings}
                </button>
              </div>
            </div>,
            document.body,
          )
        : null}
    </aside>
  );
}