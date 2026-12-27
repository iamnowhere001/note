/**
 * 相关挑选交互状态（M104-09）：右栏「让大模型挑一挑」。
 * - 先读本机缓存（命中即展示，不弹预览、不发请求）；未命中且本设备首次发送 → preview；确认后请求。
 * - 只重排右栏展示并附理由；不改笔记；切回本机排序或当前笔记 / 候选变了即丢旧的挑选结果。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { requestRelatedPick } from '../../api/llm.ts';
import type { LlmErrorCode } from '../../design/llmCopy.ts';
import {
  buildRelatedCandidates,
  isRelatedPickEligible,
  markRelatedPickNoticeSeen,
  readRelatedPick,
  relatedPickCacheKey,
  relatedPickNoticeSeen,
  type RelatedPickInput,
  type RelatedPickValue,
} from '../../domain/ai/relatedPick.ts';
import type { LlmConfig } from '../../domain/ai/llmConfig.ts';
import type { NoteView } from '../../domain/notes/view.ts';
import type { RelatedMatch } from '../../domain/notes/related.ts';
import { readActiveLlmConfig } from '../../domain/prefs/llmPrefs.ts';

export interface RelatedPickItem {
  match: RelatedMatch;
  note: NoteView;
}

export type RelatedPickPhase = 'idle' | 'preview' | 'busy' | 'stopped' | 'ok' | 'error' | 'silence';

export interface RelatedPickState {
  input: RelatedPickInput | null;
  eligible: boolean;
  phase: RelatedPickPhase;
  mode: 'local' | 'ai';
  value: RelatedPickValue | null;
  error: LlmErrorCode | null;
  notice: LlmConfig | null;
  /** 当前应展示的右栏列表：本机排序原样，或大模型挑选后的 ≤3 条（附理由） */
  items: ReadonlyArray<{ match: RelatedMatch; note: NoteView; reason?: string }>;
  open: () => void;
  backLocal: () => void;
  confirm: () => void;
  cancelPreview: () => void;
  retry: () => void;
  stop: () => void;
}

interface Params {
  current: NoteView | null;
  related: readonly RelatedPickItem[];
  ready: boolean;
}

export function useRelatedPick({ current, related, ready }: Params): RelatedPickState {
  const [phase, setPhase] = useState<RelatedPickPhase>('idle');
  const [mode, setMode] = useState<'local' | 'ai'>('local');
  const [value, setValue] = useState<RelatedPickValue | null>(null);
  const [error, setError] = useState<LlmErrorCode | null>(null);
  const [notice, setNotice] = useState<LlmConfig | null>(null);
  const seq = useRef(0);

  const input = useMemo<RelatedPickInput | null>(() => {
    if (!current) return null;
    return {
      noteId: current.id,
      content: current.content,
      candidates: buildRelatedCandidates(related.map((item) => ({ id: item.note.id, content: item.note.content }))),
    };
  }, [current, related]);

  const inputKey = input ? relatedPickCacheKey(input) : '';

  // 当前笔记或任一候选摘要变了 / 功能关掉：丢弃旧的挑选结果，回到本机排序（绝不在后台自动再请求）
  useEffect(() => {
    seq.current += 1;
    setPhase('idle');
    setMode('local');
    setValue(null);
    setError(null);
    setNotice(null);
  }, [inputKey, ready]);

  const run = useCallback(
    async (config: LlmConfig, target: RelatedPickInput) => {
      const id = ++seq.current;
      setPhase('busy');
      setError(null);
      setNotice(null);
      const res = await requestRelatedPick(config, target);
      if (id !== seq.current) return;
      if (res.status === 'ok') {
        setValue(res.annotation);
        setMode('ai');
        setPhase('ok');
      } else if (res.status === 'silence') {
        setValue(null);
        setMode('local');
        setPhase('silence');
      } else {
        setValue(null);
        setMode('local');
        setError(res.code);
        setPhase('error');
      }
    },
    [],
  );

  const open = useCallback(() => {
    if (!ready || !input || !isRelatedPickEligible(input)) return;
    const config = readActiveLlmConfig();
    if (!config) return;
    const cached = readRelatedPick(input);
    if (cached) {
      setValue(cached);
      setMode('ai');
      setError(null);
      setPhase('ok');
      return;
    }
    if (!relatedPickNoticeSeen()) {
      setNotice(config);
      setMode('local');
      setPhase('preview');
      return;
    }
    void run(config, input);
  }, [ready, input, run]);

  const backLocal = useCallback(() => {
    seq.current += 1;
    setMode('local');
    if (phase === 'busy') setPhase('idle');
  }, [phase]);

  const confirm = useCallback(() => {
    if (!notice || !input) return;
    markRelatedPickNoticeSeen();
    void run(notice, input);
  }, [notice, input, run]);

  const cancelPreview = useCallback(() => {
    setNotice(null);
    setPhase('idle');
  }, []);

  const stop = useCallback(() => {
    if (phase !== 'busy') return;
    seq.current += 1;
    setMode('local');
    setError(null);
    setPhase('stopped');
  }, [phase]);

  const retry = useCallback(() => {
    if (!input || !ready) return;
    // 停止等待后后台可能已写回本机缓存：重试优先直接展示，不重复请求
    if (phase === 'stopped') {
      const cached = readRelatedPick(input);
      if (cached) {
        setValue(cached);
        setMode('ai');
        setError(null);
        setPhase('ok');
        return;
      }
    }
    const config = readActiveLlmConfig();
    if (!config) return;
    void run(config, input);
  }, [input, ready, run, phase]);

  const items = useMemo(() => {
    if (mode === 'ai' && value) {
      const byId = new Map(related.map((item) => [item.note.id, item]));
      const picked = value.picks.flatMap((pick) => {
        const item = byId.get(pick.id);
        return item ? [{ ...item, reason: pick.reason }] : [];
      });
      if (picked.length > 0) return picked;
    }
    return related.map((item) => ({ ...item }));
  }, [mode, value, related]);

  return {
    input,
    eligible: Boolean(input && isRelatedPickEligible(input)),
    phase,
    mode,
    value,
    error,
    notice,
    items,
    open,
    backLocal,
    confirm,
    cancelPreview,
    retry,
    stop,
  };
}
