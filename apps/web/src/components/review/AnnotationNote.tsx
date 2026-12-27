/**
 * 页边朱批：批注共享组件（ADR-0033 / M54-02）。
 * - 同一位置兼容「本机提示」与「大模型批注」：有批注且未切回本机时显示批注，可随时看本机提示/回到批注。
 * - 关闭总开关或该项功能开关（useLlmTaskReady 为假）时不读缓存、不显示任何大模型批注（修 G1）。
 * - 首次点击先出「发送预览」（每设备一次）；沉默不报错；失败行内提示 + 再试一次；无成功 Toast。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { requestAnnotation } from '../../api/llm.ts';
import {
  annotationKeyFor,
  annotationLensOf,
  annotationNoticeSeen,
  annotationSendSummary,
  isAnnotationInputEligible,
  isPairAnnotationInput,
  markAnnotationNoticeSeen,
  readAnnotationForInput,
  removeAnnotationForInput,
  type AnnotationInput,
  type AnnotationLens,
} from '../../domain/ai/annotation.ts';
import type { GuideLine } from '../../domain/walk/guide.ts';
import { useAnnotationRequest } from '../../hooks/useAnnotationRequest.ts';
import { useLlmTaskReady } from '../../hooks/useLlm.ts';
import {
  ANNOTATION_LENS_LABEL,
  annotAboutMeta,
  annotLensSuffix,
  annotPreviewBody,
  annotPreviewTitle,
} from '../../design/annotationCopy.ts';
import { COPY } from '../../design/copy.ts';
import { llmProviderPreset } from '../../design/llmCopy.ts';
import { IconSparkles } from '../icons/Icon.tsx';
import { useMenuPopover } from '../ui/useMenuPopover.ts';
import { AnnotationLensMenu } from './AnnotationLensMenu.tsx';
import '../../styles/annotation.css';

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
  /** 从笔记菜单/回顾入口展开时：打开即发起一次（首次仍先出预览；已有缓存只展示） */
  autoAsk?: boolean;
  /** 提供时在底部显示「收起」（笔记/回顾可收起；漫步不传） */
  onCollapse?: () => void;
}

export function AnnotationNote({ input, localLines = [], label, className = '', now, autoAsk = false, onCollapse }: AnnotationNoteProps) {
  const isPair = isPairAnnotationInput(input);
  const llmReady = useLlmTaskReady(isPair ? 'annotation.pair' : 'annotation.single');
  // 视角（M104-05）：单卡可选提问 / 盲点 / 行动 / 连接；对读固定提问；换卡回到默认提问
  const baseKey = `${input.noteId}:${input.content}`;
  const [lens, setLens] = useState<AnnotationLens>(() => annotationLensOf(input));
  const [askLens, setAskLens] = useState<AnnotationLens | null>(null);
  const effectiveInput = isPair || lens === 'ask' ? input : { ...input, lens };
  const stageKey = annotationKeyFor(effectiveInput);
  const canAsk = llmReady && isAnnotationInputEligible(input);
  const rootRef = useRef<HTMLElement>(null);
  const aboutBtnRef = useRef<HTMLButtonElement>(null);
  const aboutRef = useRef<HTMLDivElement>(null);

  const [localKey, setLocalKey] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [aboutOpen, setAboutOpen] = useState(false);
  const prevStageRef = useRef(stageKey);

  const req = useAnnotationRequest({
    input: effectiveInput,
    stageKey,
    enabled: llmReady,
    canAsk,
    autoAsk,
    readCached: readAnnotationForInput,
    removeCached: removeAnnotationForInput,
    noticeSeen: annotationNoticeSeen,
    markNoticeSeen: markAnnotationNoticeSeen,
    request: (config, value, previous) => requestAnnotation(config, { ...value, previousAnnotation: previous }),
    onBeforeRequest: () => setLocalKey(null),
  });
  const { annotation, silenced, showPreview, busy, stopped, error, notice, openAsk, stop } = req;

  // 换卡（同一组件实例复用时）：回到默认视角，清掉上一张的本机提示与关于浮层视图
  const prevBaseRef = useRef(baseKey);
  useEffect(() => {
    if (prevBaseRef.current === baseKey) return;
    prevBaseRef.current = baseKey;
    setLens(annotationLensOf(input));
    setAskLens(null);
    prevStageRef.current = stageKey;
    setLocalKey(null);
    setTick(0);
    setAboutOpen(false);
    // 只在换卡时重置视角；input 其余字段变化不重置
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseKey]);

  // 换视角（同一组件实例复用时）：清掉上一视角的本机提示与关于浮层视图；请求状态由 useAnnotationRequest 重置
  useEffect(() => {
    if (prevStageRef.current === stageKey) return;
    prevStageRef.current = stageKey;
    setLocalKey(null);
    setTick(0);
    setAboutOpen(false);
  }, [stageKey]);

  // 选了一个尚未缓存的视角：等新输入生效后按既有流程发起（首次仍先预览）
  useEffect(() => {
    if (!askLens || askLens !== lens) return;
    setAskLens(null);
    if (busy || readAnnotationForInput(effectiveInput) !== null) return;
    openAsk();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askLens, lens, stageKey, busy]);

  const pickLens = (next: AnnotationLens) => {
    if (busy || next === lens) return;
    setAboutOpen(false);
    setLens(next);
    if (!isPair && readAnnotationForInput({ ...input, lens: next }) === null) setAskLens(next);
  };

  // 关闭总开关：不显示关于浮层
  useEffect(() => {
    if (!llmReady) setAboutOpen(false);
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
  const displayAnnotation = annotation && !showLocal ? annotation : null;
  const localLine = localLines.length > 0 ? localLines[tick % localLines.length] : null;

  const { confirmNotice, askAgain, retry } = req;
  const clearOne = () => {
    req.clearOne();
    setAboutOpen(false);
    rootRef.current?.focus();
  };

  const goSettings = () => {
    setAboutOpen(false);
    window.location.hash = '#/settings/smart';
  };

  const annotationText = showPreview && notice
    ? annotPreviewTitle(llmProviderPreset(notice.provider).label, notice.model, isPair ? '' : annotLensSuffix(lens))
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
              <button type="button" className="btn btn-text btn-sm" onClick={req.cancelPreview}>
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
            {!isPair && lens !== 'ask' ? <span className="annot-lens">{ANNOTATION_LENS_LABEL[lens]}</span> : null}
            {displayAnnotation.model ? <span className="annot-model">{displayAnnotation.model}</span> : null}
            <span className="annot-actions">
              <button type="button" className="btn btn-text btn-sm annot-action" disabled={busy} onClick={askAgain}>
                {COPY.annotAgain}
              </button>
              {!isPair ? <AnnotationLensMenu lens={lens} busy={busy} onPick={pickLens} /> : null}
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
                  onClick={openAsk}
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
                <button type="button" className="btn btn-text btn-sm annot-action walk-muse-ai" disabled={busy} onClick={openAsk}>
                  {COPY.annotAsk}
                </button>
              ) : null}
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
            {llmReady ? (
              <button type="button" className="btn btn-text btn-sm annot-action" disabled={busy} onClick={retry}>
                {COPY.annotRetry}
              </button>
            ) : null}
          </p>
        ) : error ? (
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