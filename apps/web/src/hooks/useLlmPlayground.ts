/**
 * 设置 › 智能 ·「大模型试一试」状态机（M104-03）：
 * - 订阅大模型配置：配置不完整 → 空态（去填写）；配置完整、总开关关着也可调试（提示条上可立即启用）；
 * - 三来源素材（示例 / 我的笔记 / 自己写）→ 当前任务输入与「会发出去」提示词（与真实运行同源）；
 * - 运行 / 再跑一次统一走 runLlmTask(debug: true)：不读不写正式缓存；切任务或换素材清结果并丢弃在途结果；
 * - 调试记录只放内存（最多 20 条），切任务 / 换素材不清记录，清空即清。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { runLlmTask } from '../api/llm.ts';
import type { AnnotationInput } from '../domain/ai/annotation.ts';
import type { AnnotationLine } from '../domain/ai/annotationStore.ts';
import { appendDebugRecord, debugRecordFromRun, type LlmDebugRecord } from '../domain/ai/debugSession.ts';
import { validateLlmConfig, type LlmConfigField } from '../domain/ai/llmConfig.ts';
import {
  customMaterial,
  mineMaterial,
  PLAYGROUND_MINE_LIMIT,
  playgroundContext,
  playgroundPrompt,
  playgroundTaskInput,
  sampleMaterial,
  type PlaygroundContext,
  type PlaygroundMaterial,
  type PlaygroundNote,
  type PlaygroundSampleId,
  type PlaygroundSource,
} from '../domain/ai/playground.ts';
import type { LlmRunResult } from '../domain/ai/runMeta.ts';
import type { LlmTaskId, MapInsightInput } from '../domain/ai/taskRegistry.ts';
import type { WeeklyAnnotationInput, WeeklyAnnotationLine } from '../domain/ai/weeklyAnnotation.ts';
import type { DocSelectionInput, DocSelectionLine } from '../domain/docs/ai/selectionAsk.ts';
import type { DocDigestInput, DocDigestValue } from '../domain/docs/ai/digest.ts';
import type { DocQaInput, DocQaValue } from '../domain/docs/ai/docQa.ts';
import type { DocPolishInput, DocPolishValue } from '../domain/docs/ai/polish.ts';
import type { RelatedPickInput, RelatedPickValue } from '../domain/ai/relatedPick.ts';
import type { TagSuggestInput, TagSuggestValue } from '../domain/ai/tagSuggest.ts';
import type { WeeklyPageInput, WeeklyPageLine } from '../domain/ai/weeklyPage.ts';
import type { MapAiCache } from '../domain/map/mapInsight.ts';
import type { NoteView } from '../domain/notes/view.ts';
import { readLlmPrefs, subscribeLlmPrefs, writeLlmEnabled, type LlmPrefs } from '../domain/prefs/llmPrefs.ts';
import { LLM_PLAY_CUSTOM_MAX } from '../design/llmPlaygroundCopy.ts';

export type PlaygroundThinking = 'follow' | 'on' | 'off';

export interface PlaygroundParams {
  temperature: string;
  maxTokens: string;
  thinking: PlaygroundThinking;
}

export const DEFAULT_PLAYGROUND_PARAMS: PlaygroundParams = { temperature: '', maxTokens: '', thinking: 'follow' };

export type PlaygroundRun =
  | { taskId: 'annotation.single' | 'annotation.pair'; input: AnnotationInput; result: LlmRunResult<AnnotationLine> }
  | { taskId: 'annotation.weekly'; input: WeeklyAnnotationInput; result: LlmRunResult<WeeklyAnnotationLine> }
  | { taskId: 'map.insight'; input: MapInsightInput; result: LlmRunResult<MapAiCache> }
  | { taskId: 'doc.selection'; input: DocSelectionInput; result: LlmRunResult<DocSelectionLine> }
  | { taskId: 'doc.digest'; input: DocDigestInput; result: LlmRunResult<DocDigestValue> }
  | { taskId: 'doc.qa'; input: DocQaInput; result: LlmRunResult<DocQaValue> }
  | { taskId: 'doc.polish'; input: DocPolishInput; result: LlmRunResult<DocPolishValue> }
  | { taskId: 'related.pick'; input: RelatedPickInput; result: LlmRunResult<RelatedPickValue> }
  | { taskId: 'tag.suggest'; input: TagSuggestInput; result: LlmRunResult<TagSuggestValue> }
  | { taskId: 'weekly.page'; input: WeeklyPageInput; result: LlmRunResult<WeeklyPageLine> };

export interface PlaygroundPrompt {
  system: string;
  user: string;
}

interface RunContext {
  config: LlmPrefs['config'];
  temperature?: number;
  maxTokens?: number;
  thinking?: boolean;
}

function parseTemperature(raw: string): number | undefined {
  const text = raw.trim();
  if (text.length === 0) return undefined;
  const value = Number(text);
  return Number.isFinite(value) && value >= 0 && value <= 2 ? value : undefined;
}

function parseMaxTokens(raw: string): number | undefined {
  const text = raw.trim();
  if (!/^\d+$/.test(text)) return undefined;
  const value = Number(text);
  return Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

async function executeTask(taskId: LlmTaskId, material: PlaygroundMaterial, ctx: RunContext): Promise<PlaygroundRun> {
  const options = {
    config: ctx.config,
    debug: true,
    ...(ctx.temperature !== undefined ? { temperature: ctx.temperature } : {}),
    ...(ctx.maxTokens !== undefined ? { maxTokens: ctx.maxTokens } : {}),
    ...(ctx.thinking !== undefined ? { thinking: ctx.thinking } : {}),
  };
  switch (taskId) {
    case 'annotation.single': {
      const input = playgroundTaskInput('annotation.single', material);
      return { taskId: 'annotation.single', input, result: await runLlmTask('annotation.single', input, options) };
    }
    case 'annotation.pair': {
      const input = playgroundTaskInput('annotation.pair', material);
      return { taskId: 'annotation.pair', input, result: await runLlmTask('annotation.pair', input, options) };
    }
    case 'annotation.weekly': {
      const input = playgroundTaskInput('annotation.weekly', material);
      return { taskId: 'annotation.weekly', input, result: await runLlmTask('annotation.weekly', input, options) };
    }
    case 'weekly.page': {
      const input = playgroundTaskInput('weekly.page', material);
      return { taskId: 'weekly.page', input, result: await runLlmTask('weekly.page', input, options) };
    }
    case 'doc.selection': {
      const input = playgroundTaskInput('doc.selection', material);
      return { taskId: 'doc.selection', input, result: await runLlmTask('doc.selection', input, options) };
    }
    case 'doc.digest': {
      const input = playgroundTaskInput('doc.digest', material);
      return { taskId: 'doc.digest', input, result: await runLlmTask('doc.digest', input, options) };
    }
    case 'doc.qa': {
      const input = playgroundTaskInput('doc.qa', material);
      return { taskId: 'doc.qa', input, result: await runLlmTask('doc.qa', input, options) };
    }
    case 'doc.polish': {
      const input = playgroundTaskInput('doc.polish', material);
      return { taskId: 'doc.polish', input, result: await runLlmTask('doc.polish', input, options) };
    }
    case 'related.pick': {
      const input = playgroundTaskInput('related.pick', material);
      return { taskId: 'related.pick', input, result: await runLlmTask('related.pick', input, options) };
    }
    case 'tag.suggest': {
      const input = playgroundTaskInput('tag.suggest', material);
      return { taskId: 'tag.suggest', input, result: await runLlmTask('tag.suggest', input, options) };
    }
    case 'map.insight': {
      const input = playgroundTaskInput('map.insight', material);
      return { taskId: 'map.insight', input, result: await runLlmTask('map.insight', input, options) };
    }
  }
}

export interface UseLlmPlaygroundResult {
  prefs: LlmPrefs;
  configOk: boolean;
  missingField: LlmConfigField | null;
  taskId: LlmTaskId;
  setTaskId: (next: LlmTaskId) => void;
  source: PlaygroundSource;
  setSource: (next: PlaygroundSource) => void;
  sampleId: PlaygroundSampleId;
  setSampleId: (next: PlaygroundSampleId) => void;
  mineNotes: readonly PlaygroundNote[];
  mineNoteId: string;
  setMineNoteId: (next: string) => void;
  customText: string;
  setCustomText: (next: string) => void;
  params: PlaygroundParams;
  setParams: (patch: Partial<PlaygroundParams>) => void;
  material: PlaygroundMaterial | null;
  prompt: PlaygroundPrompt | null;
  promptChars: number;
  context: PlaygroundContext | null;
  canRun: boolean;
  busy: boolean;
  run: PlaygroundRun | null;
  history: readonly LlmDebugRecord[];
  clearHistory: () => void;
  invoke: () => Promise<void>;
  rerun: () => Promise<void>;
  enable: () => void;
  focusConfig: () => void;
}

const CONFIG_FIELD_IDS: Record<LlmConfigField, string> = {
  baseUrl: 'llm-base-url',
  model: 'llm-model',
  apiKey: 'llm-api-key',
};

export function useLlmPlayground(notes: readonly NoteView[], now: number): UseLlmPlaygroundResult {
  const [prefs, setPrefs] = useState<LlmPrefs>(readLlmPrefs);
  useEffect(() => subscribeLlmPrefs(() => setPrefs(readLlmPrefs())), []);

  const [taskId, setTaskId] = useState<LlmTaskId>('annotation.single');
  const [source, setSource] = useState<PlaygroundSource>('sample');
  const [sampleId, setSampleId] = useState<PlaygroundSampleId>('reading');
  const [mineNoteId, setMineNoteId] = useState('');
  const [customText, setCustomTextRaw] = useState('');
  const [params, setParamsState] = useState<PlaygroundParams>(DEFAULT_PLAYGROUND_PARAMS);
  const [busy, setBusy] = useState(false);
  const [run, setRun] = useState<PlaygroundRun | null>(null);
  const [history, setHistory] = useState<LlmDebugRecord[]>([]);

  const mineNotes = useMemo<PlaygroundNote[]>(
    () =>
      notes
        .filter((note) => note.deletedAt === null && (note.unlockAt == null || note.unlockAt <= now))
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, PLAYGROUND_MINE_LIMIT)
        .map((note) => ({ id: note.id, content: note.content, createdAt: note.createdAt })),
    [notes, now],
  );
  const minePrimary = mineNotes.find((note) => note.id === mineNoteId) ?? mineNotes[0];
  const effectiveMineId = minePrimary?.id ?? '';

  const material = useMemo<PlaygroundMaterial | null>(() => {
    if (source === 'sample') return sampleMaterial(sampleId, now);
    if (source === 'custom') return customMaterial(customText.slice(0, LLM_PLAY_CUSTOM_MAX), now);
    return minePrimary ? mineMaterial(minePrimary, mineNotes, now) : null;
  }, [source, sampleId, customText, minePrimary, mineNotes, now]);

  const prompt = useMemo(() => (material ? playgroundPrompt(taskId, material) : null), [taskId, material]);
  const promptChars = prompt ? prompt.system.length + prompt.user.length : 0;
  const context = useMemo(() => (material ? playgroundContext(taskId, material) : null), [taskId, material]);

  const validation = validateLlmConfig(prefs.config);
  const configOk = validation.ok;
  const missingField = validation.ok ? null : (validation.issues[0] ?? null);
  const canRun = configOk && material !== null && material.primary.content.trim().length > 0;

  const stageKey = `${taskId}|${source}|${sampleId}|${effectiveMineId}|${customText}`;
  const stageRef = useRef(stageKey);
  stageRef.current = stageKey;
  const tokenRef = useRef(0);
  const busyRef = useRef(false);

  // 切换任务 / 素材：右栏结果清空，并丢弃在途请求的结果
  useEffect(() => {
    tokenRef.current += 1;
    busyRef.current = false;
    setBusy(false);
    setRun(null);
  }, [stageKey]);

  const setCustomText = useCallback((next: string) => setCustomTextRaw(next.slice(0, LLM_PLAY_CUSTOM_MAX)), []);
  const setParams = useCallback((patch: Partial<PlaygroundParams>) => setParamsState((prev) => ({ ...prev, ...patch })), []);

  const execute = useCallback(async () => {
    if (!material || busyRef.current) return;
    if (material.primary.content.trim().length === 0) return;
    const current = readLlmPrefs();
    if (!validateLlmConfig(current.config).ok) return;
    const stageAtStart = stageRef.current;
    const seq = tokenRef.current + 1;
    tokenRef.current = seq;
    busyRef.current = true;
    setBusy(true);
    setRun(null);
    const outcome = await executeTask(taskId, material, {
      config: current.config,
      temperature: parseTemperature(params.temperature),
      maxTokens: parseMaxTokens(params.maxTokens),
      thinking: params.thinking === 'follow' ? undefined : params.thinking === 'on',
    });
    if (tokenRef.current !== seq || stageRef.current !== stageAtStart) return;
    busyRef.current = false;
    setBusy(false);
    setRun(outcome);
    setHistory((prev) => appendDebugRecord(prev, debugRecordFromRun(outcome.taskId, outcome.result, seq, Date.now())));
  }, [material, params, taskId]);

  const clearHistory = useCallback(() => setHistory([]), []);
  const enable = useCallback(() => writeLlmEnabled(true), []);

  const focusConfig = useCallback(() => {
    if (typeof document === 'undefined') return;
    const latest = validateLlmConfig(readLlmPrefs().config);
    const first = latest.issues[0] ?? missingField ?? 'apiKey';
    const node = document.getElementById(CONFIG_FIELD_IDS[first]);
    if (!node) return;
    node.scrollIntoView({ block: 'center', behavior: 'smooth' });
    if (node instanceof HTMLElement) node.focus({ preventScroll: true });
  }, [missingField]);

  return {
    prefs,
    configOk,
    missingField,
    taskId,
    setTaskId,
    source,
    setSource,
    sampleId,
    setSampleId,
    mineNotes,
    mineNoteId: effectiveMineId,
    setMineNoteId,
    customText,
    setCustomText,
    params,
    setParams,
    material,
    prompt,
    promptChars,
    context,
    canRun,
    busy,
    run,
    history,
    clearHistory,
    invoke: execute,
    rerun: execute,
    enable,
    focusConfig,
  };
}