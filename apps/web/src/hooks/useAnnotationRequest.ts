/**
 * 批注请求状态机（单卡批注与周记批注共用）：缓存读取、首次发送预览、请求与静默/错误处理、
 * 再问/重试/清除、换槽位重置与入口自动邀请一次。两个批注组件只保留各自的展示差异。
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { AnnotationResultOf } from '../domain/ai/annotation.ts';
import type { AnnotationLine } from '../domain/ai/annotationStore.ts';
import type { LlmConfig } from '../domain/ai/llmConfig.ts';
import { readActiveLlmConfig } from '../domain/prefs/llmPrefs.ts';
import { llmErrorText } from '../design/llmCopy.ts';

export interface UseAnnotationRequestOptions<Input, Line extends AnnotationLine = AnnotationLine> {
  input: Input;
  /** 当前输入槽位键：换卡/换周/正文变化即变化 */
  stageKey: string;
  /** 总开关是否开启；关闭时不读缓存、不显示批注 */
  enabled: boolean;
  /** 当前输入是否有资格请求（如正文足够长） */
  canAsk: boolean;
  /** 进入即自动邀请一次 */
  autoAsk: boolean;
  readCached: (input: Input) => Line | null;
  removeCached: (input: Input) => void;
  noticeSeen: () => boolean;
  markNoticeSeen: () => void;
  request: (config: LlmConfig, input: Input, previous: string | null) => Promise<AnnotationResultOf<Line>>;
  /** 请求真正发出前（如清回本机提示视图） */
  onBeforeRequest?: () => void;
  /** 「再问一句 / 重试」时把上一条批注序列化回传给模型（默认取 text） */
  toPrevious?: (line: Line) => string;
}

export interface AnnotationRequestState<Line extends AnnotationLine = AnnotationLine> {
  annotation: Line | null;
  silenced: boolean;
  showPreview: boolean;
  busy: boolean;
  error: string | null;
  notice: LlmConfig | null;
  openAsk: () => void;
  confirmNotice: () => void;
  askAgain: () => void;
  retry: () => void;
  clearOne: () => void;
  cancelPreview: () => void;
}

export function useAnnotationRequest<Input, Line extends AnnotationLine = AnnotationLine>(
  options: UseAnnotationRequestOptions<Input, Line>,
): AnnotationRequestState<Line> {
  const { input, stageKey, enabled, canAsk, autoAsk, readCached, removeCached, noticeSeen, markNoticeSeen, request, onBeforeRequest, toPrevious } = options;
  const stageKeyRef = useRef(stageKey);
  stageKeyRef.current = stageKey;
  const autoAskedRef = useRef(false);
  const prevStageRef = useRef(stageKey);

  const [clearedKey, setClearedKey] = useState<string | null>(null);
  const cached = useMemo(
    () => (enabled && clearedKey !== stageKey ? readCached(input) : null),
    [enabled, clearedKey, stageKey, input, readCached],
  );
  const [generated, setGenerated] = useState<{ key: string; line: Line } | null>(null);
  const [silenceKey, setSilenceKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<LlmConfig | null>(null);

  const annotation = enabled ? (generated?.key === stageKey ? generated.line : cached) : null;
  const silenced = enabled && silenceKey === stageKey && !annotation;
  const showPreview = notice !== null && !busy;

  // 换卡/换周（同一组件实例复用时）：清掉上一槽位的临时状态；首次挂载状态本就干净，不重跑
  useEffect(() => {
    if (prevStageRef.current === stageKey) return;
    prevStageRef.current = stageKey;
    setGenerated(null);
    setSilenceKey(null);
    setClearedKey(null);
    setBusy(false);
    setError(null);
    setNotice(null);
  }, [stageKey]);

  // 关闭总开关：不显示预览
  useEffect(() => {
    if (!enabled) setNotice(null);
  }, [enabled]);

  const runRequest = async (config: LlmConfig, previous: string | null) => {
    if (busy) return;
    const reqKey = stageKey;
    setBusy(true);
    setError(null);
    onBeforeRequest?.();
    const res = await request(config, input, previous);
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
    if (!noticeSeen()) {
      setNotice(config);
      return;
    }
    void runRequest(config, null);
  };

  // 入口展开即邀请：每次挂载只自动发起一次；已有缓存、取消预览、清除或槽位变化后都不再自动重发
  useEffect(() => {
    if (!autoAsk || !canAsk || autoAskedRef.current) return;
    autoAskedRef.current = true;
    if (annotation || busy || notice) return;
    openAsk();
    // openAsk 每次渲染重建，但只在挂载后的首次邀请时需要执行
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoAsk, canAsk, annotation, busy, notice]);

  const confirmNotice = () => {
    if (!notice || busy) return;
    const config = notice;
    markNoticeSeen();
    setNotice(null);
    void runRequest(config, null);
  };

  const askAgain = () => {
    if (!annotation || busy) return;
    const config = readActiveLlmConfig();
    if (!config) {
      setError(llmErrorText('off'));
      return;
    }
    setError(null);
    void runRequest(config, toPrevious ? toPrevious(annotation) : annotation.text);
  };

  const retry = () => {
    if (busy) return;
    const config = readActiveLlmConfig();
    if (!config) {
      setError(llmErrorText('off'));
      return;
    }
    setError(null);
    void runRequest(config, annotation ? (toPrevious ? toPrevious(annotation) : annotation.text) : null);
  };

  const clearOne = () => {
    removeCached(input);
    setClearedKey(stageKey);
    setGenerated(null);
    setSilenceKey(null);
    setError(null);
  };

  const cancelPreview = () => setNotice(null);

  return {
    annotation,
    silenced,
    showPreview,
    busy,
    error,
    notice,
    openAsk,
    confirmNotice,
    askAgain,
    retry,
    clearOne,
    cancelPreview,
  };
}
