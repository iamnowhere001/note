/**
 * 可选大语言模型 API 客户端（ADR-0032）：OpenAI 兼容 Chat Completions。
 * - 只在用户显式开启并主动触发时由客户端直连用户填写的外部端点；不经过自己的 Worker，不把密钥发给其它任何地址。
 * - credentials: 'omit' + no-referrer：不带 Cookie、不带来源页；超时中止；错误只回分类码，不回显密钥或原始报错正文。
 * - M104-02 起现有四个任务经 taskRegistry 与 runLlmTask 统一调度；requestAnnotation / requestWeeklyAnnotation / requestMapInsight 保留为薄封装。
 */
import type { LlmErrorCode } from '../design/llmCopy.ts';
import { LLM_PROBE_PROMPT } from '../design/llmCopy.ts';
import type { CognitiveMap } from '../domain/map/cognitiveMap.ts';
import type { MapAiCache } from '../domain/map/mapInsight.ts';
import {
  isPairAnnotationInput,
  type AnnotationInput,
  type AnnotationResult,
  type AnnotationResultOf,
} from '../domain/ai/annotation.ts';
import type { WeeklyAnnotationInput, WeeklyAnnotationLine, WeeklyAnnotationResult } from '../domain/ai/weeklyAnnotation.ts';
import type { DocSelectionInput, DocSelectionLine, DocSelectionResult } from '../domain/docs/ai/selectionAsk.ts';
import type { DocDigestInput, DocDigestValue } from '../domain/docs/ai/digest.ts';
import type { DocQaInput, DocQaValue } from '../domain/docs/ai/docQa.ts';
import type { DocPolishInput, DocPolishValue } from '../domain/docs/ai/polish.ts';
import type { RelatedPickInput, RelatedPickValue } from '../domain/ai/relatedPick.ts';
import type { TagSuggestInput, TagSuggestValue } from '../domain/ai/tagSuggest.ts';
import type { WeeklyPageInput, WeeklyPageLine, WeeklyPageResult as WeeklyPageResultOf } from '../domain/ai/weeklyPage.ts';

export type DocDigestResult = { status: 'ok'; annotation: DocDigestValue } | { status: 'silence' } | { status: 'error'; code: LlmErrorCode };
export type DocQaResult = { status: 'ok'; annotation: DocQaValue } | { status: 'silence' } | { status: 'error'; code: LlmErrorCode };
export type DocPolishResult = { status: 'ok'; annotation: DocPolishValue } | { status: 'error'; code: LlmErrorCode };
export type WeeklyPageResult = WeeklyPageResultOf;
export type RelatedPickResult = { status: 'ok'; annotation: RelatedPickValue } | { status: 'silence' } | { status: 'error'; code: LlmErrorCode };
export type TagSuggestResult = { status: 'ok'; annotation: TagSuggestValue } | { status: 'silence' } | { status: 'error'; code: LlmErrorCode };
import {
  buildChatBody,
  llmHttpError,
  parseChatPayload,
  parseChatResponse,
  type LlmMessage,
  type LlmRequestOptions,
  type LlmResult,
} from '../domain/ai/llm.ts';
import { chatCompletionsUrl, normalizeLlmConfig, validateLlmConfig, type LlmConfig } from '../domain/ai/llmConfig.ts';
import { elapsedSince, makeRunMeta, monotonicMs, promptCharsOf, type LlmRunResult } from '../domain/ai/runMeta.ts';
import { recordLlmUsage } from '../domain/ai/usageLedger.ts';
import { isLlmTaskId, llmTaskSpec, type LlmTaskId, type LlmTaskInput, type LlmTaskValue } from '../domain/ai/taskRegistry.ts';

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export interface ChatOptions extends LlmRequestOptions {
  timeoutMs?: number;
  fetchImpl?: FetchLike;
}

export type LlmTaskResult<T> = { ok: true; value: T } | { ok: false; code: LlmErrorCode };

export interface LlmRunOptions extends ChatOptions {
  /** 本次使用的配置（显式传参，与 requestXxx 一致；不给缺省读取留出绕过总开关的路径） */
  config: LlmConfig;
  /** 调试模式（M104-03 校样台）：既不读也不写正式缓存，照常发请求并回传运行元信息 */
  debug?: boolean;
  /** 强制重新请求：跳过读缓存，成功后照常写缓存（「再问一句」「再跑一次」） */
  refresh?: boolean;
}

const DEFAULT_TIMEOUT_MS = 30_000;

/** DeepSeek 的 deepseek-flash 默认开启思考模式：探针与一句话批注显式关闭，避免几十秒等待与额外计费；其它服务商不发送该参数 */
function withFastThinking(config: LlmConfig, options: ChatOptions): ChatOptions {
  return config.provider === 'deepseek' ? { thinking: false, ...options } : options;
}

function resolveFetch(fetchImpl?: FetchLike): FetchLike | null {
  if (fetchImpl) return fetchImpl;
  return typeof fetch === 'function' ? (input, init) => fetch(input, init) : null;
}

/** 通用对话补全：配置不完整时不发请求；网络/超时/HTTP 错误统统收敛成分类码 */
export async function chatCompletion(
  config: LlmConfig,
  messages: readonly LlmMessage[],
  options: ChatOptions = {},
): Promise<LlmResult> {
  const normalized = normalizeLlmConfig(config);
  if (!validateLlmConfig(normalized).ok) return { ok: false, code: 'config' };
  const endpoint = chatCompletionsUrl(normalized.baseUrl);
  if (!endpoint) return { ok: false, code: 'config' };
  const fetchImpl = resolveFetch(options.fetchImpl);
  if (!fetchImpl) return { ok: false, code: 'network' };
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (normalized.apiKey.length > 0) headers.authorization = `Bearer ${normalized.apiKey}`;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  try {
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      headers,
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      body: JSON.stringify(buildChatBody(normalized.model, messages, options)),
      signal: controller.signal,
    });
    const raw = await res.text();
    if (!res.ok) return llmHttpError(res.status);
    const data = parseChatPayload(raw);
    if (data === null) return { ok: false, code: 'bad_response' };
    return parseChatResponse(data, normalized.model);
  } catch {
    return { ok: false, code: timedOut ? 'timeout' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}

/** 连接测试：只发固定探针，不包含任何笔记内容；不带 temperature / max_tokens，兼容推理模型与仅接受默认参数的端点 */
export async function testLlmConnection(
  config: LlmConfig,
  options: ChatOptions = {},
): Promise<LlmResult> {
  return chatCompletion(
    config,
    [
      { role: 'system', content: LLM_PROBE_PROMPT.system },
      { role: 'user', content: LLM_PROBE_PROMPT.user },
    ],
    { timeoutMs: 30_000, ...withFastThinking(config, options) },
  );
}

/** 统一运行选项收敛成 chatCompletion 选项：超时默认取任务配置；快任务在 DeepSeek 上默认关思考（调用方可显式覆盖）；不夹带 config / debug / refresh */
function chatOptionsFor(options: LlmRunOptions, timeoutMs: number, fastThinking: boolean): ChatOptions {
  const chat: ChatOptions = { timeoutMs: options.timeoutMs ?? timeoutMs };
  if (options.fetchImpl) chat.fetchImpl = options.fetchImpl;
  if (options.temperature !== undefined) chat.temperature = options.temperature;
  if (options.maxTokens !== undefined) chat.maxTokens = options.maxTokens;
  if (options.thinking !== undefined) chat.thinking = options.thinking;
  else if (fastThinking && options.config.provider === 'deepseek') chat.thinking = false;
  return chat;
}

function failedRun<K extends LlmTaskId>(
  taskId: K,
  code: LlmErrorCode,
  meta: { model?: string | null; elapsedMs?: number; promptChars?: number; replyChars?: number },
): LlmRunResult<LlmTaskValue<K>> {
  return {
    ok: false,
    code,
    meta: makeRunMeta({
      taskId,
      model: meta.model ?? null,
      elapsedMs: meta.elapsedMs ?? 0,
      promptChars: meta.promptChars ?? 0,
      replyChars: meta.replyChars ?? 0,
      errorCode: code,
    }),
  };
}

/** 统一大模型任务运行（M104-02）：注册表取任务描述 → 缓存优先（refresh / debug 可跳过）→ 发请求 → 输出契约 → 写缓存 → 运行元信息
 *  - 默认缓存优先：命中时直接返回缓存值与 meta.cached=true / elapsedMs=0，不产生任何请求；
 *  - debug 不读不写正式缓存；refresh 跳过读缓存但成功后仍写缓存；
 *  - 任何失败 / 沉默 / 无效输出都带 meta（含 errorCode），不抛异常、不自动重试 */
export async function runLlmTask<K extends LlmTaskId>(
  taskId: K,
  input: LlmTaskInput<K>,
  options: LlmRunOptions,
): Promise<LlmRunResult<LlmTaskValue<K>>> {
  if (!isLlmTaskId(taskId)) return failedRun(taskId, 'invalid_output', {});
  const spec = llmTaskSpec(taskId);
  const prompt = spec.buildPrompt(input);
  const promptChars = promptCharsOf(prompt);
  const debug = options.debug === true;
  const refresh = options.refresh === true;

  if (!debug && !refresh && spec.readCache) {
    const cached = spec.readCache(input);
    if (cached !== null) {
      return {
        ok: true,
        value: cached,
        meta: makeRunMeta({
          taskId,
          model: spec.cachedModel?.(cached) ?? null,
          elapsedMs: 0,
          cached: true,
          promptChars,
          replyChars: spec.valueChars?.(cached) ?? 0,
        }),
      };
    }
  }

  const started = monotonicMs();
  const res = await chatCompletion(
    options.config,
    [
      { role: 'system', content: prompt.system },
      { role: 'user', content: prompt.user },
    ],
    chatOptionsFor(options, spec.timeoutMs, spec.fastThinking),
  );
  const elapsedMs = elapsedSince(started);
  const base = { model: res.ok ? res.model : null, elapsedMs, promptChars };
  if (!res.ok) {
    // 配置不完整 / 不可用不记用量；真实发出的请求（含失败响应）记 1 次
    if (res.code !== 'config' && res.code !== 'off') recordLlmUsage({ taskId, debug, usage: undefined });
    return failedRun(taskId, res.code, base);
  }
  // 每次非缓存运行（含调试）都计入本机用量；没有 usage 只记次数不估算 tokens
  recordLlmUsage({ taskId, debug, usage: res.usage });

  const parsed = spec.parse(res.text, res.model, input);
  if (parsed.status === 'silence') {
    return {
      ok: true,
      silence: true,
      meta: makeRunMeta({ taskId, ...base, usage: res.usage, replyChars: res.text.length }),
    };
  }
  if (parsed.status === 'error') {
    return failedRun(taskId, parsed.code, { ...base, replyChars: res.text.length });
  }
  let value = parsed.value;
  if (!debug && spec.persist) {
    const saved = spec.persist(input, value);
    if (saved === null) return failedRun(taskId, 'invalid_output', { ...base, replyChars: res.text.length });
    value = saved;
  }
  return {
    ok: true,
    value,
    meta: makeRunMeta({ taskId, ...base, usage: res.usage, replyChars: res.text.length }),
  };
}

function toAnnotationResult<Line>(res: LlmRunResult<Line>): AnnotationResultOf<Line> {
  if (!res.ok) return { status: 'error', code: res.code };
  if ('silence' in res) return { status: 'silence' };
  return { status: 'ok', annotation: res.value };
}

/** 大模型批注（ADR-0033）：经注册表调度单卡 / 对读批注任务；保持「调用即请求」（refresh），成功后写本机缓存 v3（键含视角 / 来路）
 *  - 沉默哨兵不写缓存、不算错误；写入失败仍返回本次结果；错误只回分类码 */
export async function requestAnnotation(
  config: LlmConfig,
  input: AnnotationInput,
  options: ChatOptions = {},
): Promise<AnnotationResult> {
  const taskId = isPairAnnotationInput(input) ? 'annotation.pair' : 'annotation.single';
  const res = await runLlmTask(taskId, input, { ...options, config, refresh: true });
  return toAnnotationResult(res);
}

/** 周记批注（L2，ADR-0034）：经注册表调度周记批注任务；保持「调用即请求」（refresh），成功后写周快照缓存
 *  - 沉默哨兵不写缓存、不算错误；写入失败仍返回本次结果；错误只回分类码 */
export async function requestWeeklyAnnotation(
  config: LlmConfig,
  input: WeeklyAnnotationInput,
  options: ChatOptions = {},
): Promise<WeeklyAnnotationResult> {
  const res = await runLlmTask('annotation.weekly', input, { ...options, config, refresh: true });
  return toAnnotationResult<WeeklyAnnotationLine>(res);
}

/** 本周一页（M104-10，洞见层）：经注册表调度 weekly.page；调用即请求（refresh），成功后写 note.weekly.page.v1.* 周快照缓存；不写笔记，存卡由用户确认后另走笔记创建 */
export async function requestWeeklyPage(
  config: LlmConfig,
  input: WeeklyPageInput,
  options: ChatOptions = {},
): Promise<WeeklyPageResult> {
  const res = await runLlmTask('weekly.page', input, { ...options, config, refresh: true });
  return toAnnotationResult<WeeklyPageLine>(res);
}

/** 认知地图「用大模型解读」：经注册表调度地图解读任务；保持「调用即请求」（refresh），成功后写本机缓存 */
export async function requestMapInsight(
  config: LlmConfig,
  map: CognitiveMap,
  snippets: ReadonlyMap<string, string>,
  options: ChatOptions = {},
): Promise<LlmTaskResult<MapAiCache>> {
  const res = await runLlmTask('map.insight', { map, snippets }, { ...options, config, refresh: true });
  if (res.ok) return 'silence' in res ? { ok: false, code: 'invalid_output' } : { ok: true, value: res.value };
  return { ok: false, code: res.code };
}
/** 文档选区问 AI（M104-06）：经注册表调度 doc.selection；保持「调用即请求」（refresh），成功后写 note.doc.ai.v1 缓存
 *  - 沉默哨兵不写缓存、不算错误；错误只回分类码 */
export async function requestDocSelection(
  config: LlmConfig,
  input: DocSelectionInput,
  options: ChatOptions = {},
): Promise<DocSelectionResult> {
  const res = await runLlmTask('doc.selection', input, { ...options, config, refresh: true });
  return toAnnotationResult<DocSelectionLine>(res) satisfies DocSelectionResult;
}

/** 文档要点（M104-07）：经注册表调度 doc.digest；调用即请求（refresh），成功后写 note.doc.ai.v1.*.digest 缓存 */
export async function requestDocDigest(
  config: LlmConfig,
  input: DocDigestInput,
  options: ChatOptions = {},
): Promise<DocDigestResult> {
  const res = await runLlmTask('doc.digest', input, { ...options, config, refresh: true });
  return toAnnotationResult<DocDigestValue>(res);
}

/** 文档问答（M104-07）：经注册表调度 doc.qa；调用即请求，v1 不写缓存；依据不足固定句回 silence */
export async function requestDocQa(
  config: LlmConfig,
  input: DocQaInput,
  options: ChatOptions = {},
): Promise<DocQaResult> {
  const res = await runLlmTask('doc.qa', input, { ...options, config, refresh: true });
  return toAnnotationResult<DocQaValue>(res);
}

/** 选区润色 / 改写（M104-08，起草层，ADR-0058）：经注册表调度 doc.polish；调用即请求，不写缓存，写入只发生在用户确认后 */
export async function requestDocPolish(
  config: LlmConfig,
  input: DocPolishInput,
  options: ChatOptions = {},
): Promise<DocPolishResult> {
  const res = await runLlmTask('doc.polish', input, { ...options, config, refresh: true });
  if (!res.ok) return { status: 'error', code: res.code };
  if ('silence' in res) return { status: 'error', code: 'invalid_output' };
  return { status: 'ok', annotation: res.value };
}

/** 相关挑选（M104-09，洞见层）：经注册表调度 related.pick；调用即请求，成功后写 note.related.ai.v1.* 缓存 */
export async function requestRelatedPick(
  config: LlmConfig,
  input: RelatedPickInput,
  options: ChatOptions = {},
): Promise<RelatedPickResult> {
  const res = await runLlmTask('related.pick', input, { ...options, config, refresh: true });
  return toAnnotationResult<RelatedPickValue>(res);
}

/** 标签建议（M104-09，洞见层）：经注册表调度 tag.suggest；调用即请求，不写缓存；点 chip 才写标签 */
export async function requestTagSuggest(
  config: LlmConfig,
  input: TagSuggestInput,
  options: ChatOptions = {},
): Promise<TagSuggestResult> {
  const res = await runLlmTask('tag.suggest', input, { ...options, config, refresh: true });
  return toAnnotationResult<TagSuggestValue>(res);
}
