/**
 * 大模型任务注册表（M104-02 / 大模型能力增强方案 v2 §7.2）：把现有四个任务登记为
 * 「任务 id → 输入 / 输出类型、层级、超时、思考策略、提示词、输出契约与本机缓存读写」的唯一描述。
 * 纯描述与纯函数，不联网、不读 React；统一执行在 api/llm.ts 的 runLlmTask。
 */
import {
  buildAnnotationPrompt,
  parseAnnotationReply,
  readAnnotationForInput,
  writeAnnotationForInput,
  type AnnotationInput,
  type AnnotationLine,
} from './annotation.ts';
import {
  buildWeeklyAnnotationPrompt,
  parseWeeklyAnnotationReply,
  readWeeklyAnnotation,
  writeWeeklyAnnotation,
  type WeeklyAnnotationInput,
  type WeeklyAnnotationLine,
} from './weeklyAnnotation.ts';
import {
  buildMapPrompt,
  parseLlmMapResponse,
  readLlmMap,
  writeLlmMap,
  type MapAiCache,
} from '../map/mapInsight.ts';
import {
  buildDocSelectionPrompt,
  parseDocSelectionReply,
  readDocSelection,
  writeDocSelection,
  type DocSelectionInput,
  type DocSelectionLine,
} from '../docs/ai/selectionAsk.ts';
import {
  buildDocDigestPrompt,
  parseDocDigestReply,
  readDocDigest,
  writeDocDigest,
  type DocDigestInput,
  type DocDigestValue,
} from '../docs/ai/digest.ts';
import {
  buildDocQaPrompt,
  parseDocQaReply,
  type DocQaInput,
  type DocQaValue,
} from '../docs/ai/docQa.ts';
import {
  buildDocPolishPrompt,
  parseDocPolishReply,
  type DocPolishInput,
  type DocPolishValue,
} from '../docs/ai/polish.ts';
import {
  buildRelatedPickPrompt,
  parseRelatedPickReply,
  readRelatedPick,
  writeRelatedPick,
  type RelatedPickInput,
  type RelatedPickValue,
} from './relatedPick.ts';
import {
  buildTagSuggestPrompt,
  parseTagSuggestReply,
  type TagSuggestInput,
  type TagSuggestValue,
} from './tagSuggest.ts';
import { weeklyPageSpec } from './weeklyPageSpec.ts';
import type { WeeklyPageInput, WeeklyPageLine } from './weeklyPage.ts';
import type { CognitiveMap } from '../map/cognitiveMap.ts';

/** 三层能力模型（已审定）：旁注 / 洞见 / 起草；本批只有旁注与洞见任务，起草留给文档写回任务 */
export type LlmTaskLayer = 'sidenote' | 'insight' | 'draft';

export interface LlmPrompt {
  system: string;
  user: string;
}

export interface MapInsightInput {
  map: CognitiveMap;
  /** 每片高地首张代表卡的纯文本摘录（id → 文本），由调用方按最少片段准备 */
  snippets: ReadonlyMap<string, string>;
}

export interface LlmTaskInputMap {
  'annotation.single': AnnotationInput;
  'annotation.pair': AnnotationInput;
  'annotation.weekly': WeeklyAnnotationInput;
  'map.insight': MapInsightInput;
  'doc.selection': DocSelectionInput;
  'doc.digest': DocDigestInput;
  'doc.qa': DocQaInput;
  'doc.polish': DocPolishInput;
  'related.pick': RelatedPickInput;
  'tag.suggest': TagSuggestInput;
  'weekly.page': WeeklyPageInput;
}

export interface LlmTaskValueMap {
  'annotation.single': AnnotationLine;
  'annotation.pair': AnnotationLine;
  'annotation.weekly': WeeklyAnnotationLine;
  'map.insight': MapAiCache;
  'doc.selection': DocSelectionLine;
  'doc.digest': DocDigestValue;
  'doc.qa': DocQaValue;
  'doc.polish': DocPolishValue;
  'related.pick': RelatedPickValue;
  'tag.suggest': TagSuggestValue;
  'weekly.page': WeeklyPageLine;
}

export type LlmTaskId = keyof LlmTaskInputMap;
export type LlmTaskInput<K extends LlmTaskId> = LlmTaskInputMap[K];
export type LlmTaskValue<K extends LlmTaskId> = LlmTaskValueMap[K];

export type LlmTaskParse<T> =
  | { status: 'ok'; value: T }
  | { status: 'silence' }
  | { status: 'error'; code: 'invalid_output' };

export interface LlmTaskSpec<I, T> {
  readonly id: LlmTaskId;
  readonly layer: LlmTaskLayer;
  /** 单次请求默认超时（毫秒）；调用方可覆盖 */
  readonly timeoutMs: number;
  /** 为真且服务商为 DeepSeek 时默认关闭思考模式（沿用迁移前策略；地图解读保持服务商默认） */
  readonly fastThinking: boolean;
  buildPrompt(input: I): LlmPrompt;
  parse(raw: string, model: string | null, input: I): LlmTaskParse<T>;
  /** 读取本机缓存；无存储、未命中或结构不合法返回 null */
  readCache?(input: I): T | null;
  /** 成功后写入本机缓存并返回最终结果；返回 null 视为无效输出（调试模式不调用） */
  persist?(input: I, value: T): T | null;
  /** 缓存命中时从值里取模型名（写入 meta.model） */
  cachedModel?(value: T): string | null;
  /** 缓存命中时从值里取正文字数（写入 meta.replyChars） */
  valueChars?(value: T): number;
}

function annotationLineFromReply(reply: { text: string; model: string | null }): AnnotationLine {
  return { text: reply.text, at: Date.now(), ...(reply.model ? { model: reply.model } : {}) };
}

function annotationSpec(id: 'annotation.single' | 'annotation.pair'): LlmTaskSpec<AnnotationInput, AnnotationLine> {
  return {
    id,
    layer: 'sidenote',
    timeoutMs: 60_000,
    fastThinking: true,
    buildPrompt: buildAnnotationPrompt,
    parse: (raw, model) => {
      const reply = parseAnnotationReply(raw, model);
      if (reply.status === 'ok') return { status: 'ok', value: annotationLineFromReply(reply) };
      return reply;
    },
    readCache: readAnnotationForInput,
    persist: (input, line) => writeAnnotationForInput(input, line) ?? line,
    cachedModel: (line) => line.model ?? null,
    valueChars: (line) => line.text.length,
  };
}

const weeklySpec: LlmTaskSpec<WeeklyAnnotationInput, WeeklyAnnotationLine> = {
  id: 'annotation.weekly',
  layer: 'sidenote',
  timeoutMs: 60_000,
  fastThinking: true,
  buildPrompt: buildWeeklyAnnotationPrompt,
  parse: (raw, model) => {
    const reply = parseWeeklyAnnotationReply(raw, model);
    if (reply.status !== 'ok') return reply;
    return {
      status: 'ok',
      value: {
        keywords: reply.keywords,
        tension: reply.tension,
        question: reply.question,
        text: reply.text,
        at: Date.now(),
        ...(reply.model ? { model: reply.model } : {}),
      },
    };
  },
  readCache: readWeeklyAnnotation,
  persist: (input, line) =>
    writeWeeklyAnnotation(input, {
      keywords: line.keywords,
      tension: line.tension,
      question: line.question,
      ...(line.model ? { model: line.model } : {}),
      at: line.at,
    }) ?? line,
  cachedModel: (line) => line.model ?? null,
  valueChars: (line) => line.text.length,
};

const mapInsightSpec: LlmTaskSpec<MapInsightInput, MapAiCache> = {
  id: 'map.insight',
  layer: 'insight',
  timeoutMs: 90_000,
  fastThinking: false,
  buildPrompt: ({ map, snippets }) => buildMapPrompt(map, snippets),
  parse: (raw, model, { map }) => {
    const cache = parseLlmMapResponse(raw, map, model);
    return cache ? { status: 'ok', value: cache } : { status: 'error', code: 'invalid_output' };
  },
  readCache: ({ map }) => readLlmMap(map),
  persist: ({ map }, cache) => writeLlmMap(map, cache),
  cachedModel: (cache) => cache.model ?? null,
  valueChars: (cache) => cache.reading?.length ?? 0,
};

const docSelectionSpec: LlmTaskSpec<DocSelectionInput, DocSelectionLine> = {
  id: 'doc.selection',
  layer: 'sidenote',
  timeoutMs: 60_000,
  fastThinking: true,
  buildPrompt: buildDocSelectionPrompt,
  parse: (raw, model, input) => {
    const reply = parseDocSelectionReply(raw, model, input.action);
    if (reply.status !== 'ok') return reply;
    return {
      status: 'ok',
      value: {
        text: reply.text,
        ...(reply.keywords ? { keywords: reply.keywords } : {}),
        at: Date.now(),
        ...(reply.model ? { model: reply.model } : {}),
      },
    };
  },
  readCache: (input) => readDocSelection(input),
  persist: (input, line) =>
    writeDocSelection(input, {
      text: line.text,
      ...(line.keywords ? { keywords: line.keywords } : {}),
      ...(line.model ? { model: line.model } : {}),
      at: line.at,
    }) ?? line,
  cachedModel: (line) => line.model ?? null,
  valueChars: (line) => line.text.length + (line.keywords?.join('').length ?? 0),
};

const docDigestSpec: LlmTaskSpec<DocDigestInput, DocDigestValue> = {
  id: 'doc.digest',
  layer: 'insight',
  timeoutMs: 90_000,
  fastThinking: false,
  buildPrompt: buildDocDigestPrompt,
  parse: (raw, model) => {
    const reply = parseDocDigestReply(raw, model);
    if (reply.status !== 'ok') return reply;
    return { status: 'ok', value: reply.model ? { points: reply.points, model: reply.model, at: Date.now() } : { points: reply.points, at: Date.now() } };
  },
  readCache: (input) => readDocDigest(input),
  persist: (input, value) =>
    writeDocDigest(input, {
      points: value.points,
      ...(value.model ? { model: value.model } : {}),
      at: value.at,
    }) ?? value,
  cachedModel: (value) => value.model ?? null,
  valueChars: (value) => value.points.reduce((sum, point) => sum + point.length, 0),
};

const docQaSpec: LlmTaskSpec<DocQaInput, DocQaValue> = {
  id: 'doc.qa',
  layer: 'insight',
  timeoutMs: 90_000,
  fastThinking: false,
  buildPrompt: buildDocQaPrompt,
  parse: (raw, model, input) => {
    const reply = parseDocQaReply(raw, model, input);
    if (reply.status !== 'ok') return reply;
    return {
      status: 'ok',
      value: { answer: reply.answer, refs: reply.refs, at: Date.now(), ...(reply.model ? { model: reply.model } : {}) },
    };
  },
  valueChars: (value) => value.answer.length,
};

const docPolishSpec: LlmTaskSpec<DocPolishInput, DocPolishValue> = {
  id: 'doc.polish',
  layer: 'draft',
  timeoutMs: 90_000,
  fastThinking: false,
  buildPrompt: buildDocPolishPrompt,
  parse: (raw, model, input) => {
    const reply = parseDocPolishReply(raw, model);
    if (reply.status !== 'ok') return reply;
    return {
      status: 'ok',
      value: { text: reply.text, action: input.action, at: Date.now(), ...(reply.model ? { model: reply.model } : {}) },
    };
  },
  valueChars: (value) => value.text.length,
};

const relatedPickSpec: LlmTaskSpec<RelatedPickInput, RelatedPickValue> = {
  id: 'related.pick',
  layer: 'insight',
  timeoutMs: 90_000,
  fastThinking: false,
  buildPrompt: buildRelatedPickPrompt,
  parse: (raw, model, input) => {
    const reply = parseRelatedPickReply(raw, model, input.candidates);
    if (reply.status !== 'ok') return reply;
    return { status: 'ok', value: { picks: reply.picks, at: Date.now(), ...(reply.model ? { model: reply.model } : {}) } };
  },
  readCache: (input) => readRelatedPick(input),
  persist: (input, value) => writeRelatedPick(input, value) ?? value,
  cachedModel: (value) => value.model ?? null,
  valueChars: (value) => value.picks.reduce((sum, pick) => sum + pick.reason.length, 0),
};

const tagSuggestSpec: LlmTaskSpec<TagSuggestInput, TagSuggestValue> = {
  id: 'tag.suggest',
  layer: 'insight',
  timeoutMs: 90_000,
  fastThinking: false,
  buildPrompt: buildTagSuggestPrompt,
  parse: (raw, model, input) => {
    const reply = parseTagSuggestReply(raw, model, input.tags);
    if (reply.status !== 'ok') return reply;
    return { status: 'ok', value: { tags: reply.tags, at: Date.now(), ...(reply.model ? { model: reply.model } : {}) } };
  },
  valueChars: (value) => value.tags.join('').length,
};

export type LlmTaskSpecs = {
  [K in LlmTaskId]: LlmTaskSpec<LlmTaskInputMap[K], LlmTaskValueMap[K]>;
};

/** 已登记的任务 id（顺序即未来校样台任务 chips 的默认顺序，M104-03 可沿用） */
export const LLM_TASK_IDS: readonly LlmTaskId[] = [
  'annotation.single',
  'annotation.pair',
  'annotation.weekly',
  'map.insight',
  'doc.selection',
  'doc.digest',
  'doc.qa',
  'doc.polish',
  'related.pick',
  'tag.suggest',
  'weekly.page',
];

const LLM_TASK_SPECS: LlmTaskSpecs = {
  'annotation.single': annotationSpec('annotation.single'),
  'annotation.pair': annotationSpec('annotation.pair'),
  'annotation.weekly': weeklySpec,
  'map.insight': mapInsightSpec,
  'doc.selection': docSelectionSpec,
  'doc.digest': docDigestSpec,
  'doc.qa': docQaSpec,
  'doc.polish': docPolishSpec,
  'related.pick': relatedPickSpec,
  'tag.suggest': tagSuggestSpec,
  'weekly.page': weeklyPageSpec,
};

/** 是否已登记的任务 id（运行时兜底；TS 调用方直接受 LlmTaskId 约束） */
export function isLlmTaskId(value: string): value is LlmTaskId {
  return Object.prototype.hasOwnProperty.call(LLM_TASK_SPECS, value);
}

/** 取任务描述（输入 / 输出类型与任务 id 绑定） */
export function llmTaskSpec<K extends LlmTaskId>(taskId: K): LlmTaskSpecs[K] {
  return LLM_TASK_SPECS[taskId];
}