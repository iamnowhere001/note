/**
 * 可选大语言模型 API 客户端（ADR-0032）：OpenAI 兼容 Chat Completions。
 * - 只在用户显式开启并主动触发时由客户端直连用户填写的外部端点；不经过自己的 Worker，不把密钥发给其它任何地址。
 * - credentials: 'omit' + no-referrer：不带 Cookie、不带来源页；超时中止；错误只回分类码，不回显密钥或原始报错正文。
 */
import type { LlmErrorCode } from '../design/llmCopy.ts';
import { LLM_PROBE_PROMPT } from '../design/llmCopy.ts';
import type { CognitiveMap } from '../domain/map/cognitiveMap.ts';
import {
  buildMapPrompt,
  parseLlmMapResponse,
  writeLlmMap,
  type MapAiCache,
} from '../domain/map/mapInsight.ts';
import {
  buildAnnotationPrompt,
  parseAnnotationReply,
  writeAnnotationForInput,
  type AnnotationInput,
  type AnnotationResult,
} from '../domain/ai/annotation.ts';
import {
  buildWeeklyAnnotationPrompt,
  parseWeeklyAnnotationReply,
  writeWeeklyAnnotation,
  type WeeklyAnnotationInput,
  type WeeklyAnnotationResult,
} from '../domain/ai/weeklyAnnotation.ts';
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

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export interface ChatOptions extends LlmRequestOptions {
  timeoutMs?: number;
  fetchImpl?: FetchLike;
}

export type LlmTaskResult<T> = { ok: true; value: T } | { ok: false; code: LlmErrorCode };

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

/** 连接测试：只发固定探针，不包含任何卡片内容；不带 temperature / max_tokens，兼容推理模型与仅接受默认参数的端点 */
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

/** 大模型批注（ADR-0033）：用 buildAnnotationPrompt 的最少片段请求 → 输出契约校验 → 写本机缓存 v2
 *  - 沉默哨兵不写缓存、不算错误；写入失败仍返回本次结果；错误只回分类码 */
export async function requestAnnotation(
  config: LlmConfig,
  input: AnnotationInput,
  options: ChatOptions = {},
): Promise<AnnotationResult> {
  const prompt = buildAnnotationPrompt(input);
  const res = await chatCompletion(
    config,
    [
      { role: 'system', content: prompt.system },
      { role: 'user', content: prompt.user },
    ],
    { timeoutMs: 60_000, ...withFastThinking(config, options) },
  );
  if (!res.ok) return { status: 'error', code: res.code };
  const reply = parseAnnotationReply(res.text, res.model);
  if (reply.status !== 'ok') return reply;
  const saved = writeAnnotationForInput(input, { text: reply.text, model: reply.model ?? undefined });
  const annotation = saved ?? { text: reply.text, at: Date.now(), ...(reply.model ? { model: reply.model } : {}) };
  return { status: 'ok', annotation };
}

/** 周记批注（L2，ADR-0034）：用一周的有限片段与确定性摘要请求 → 独立两句契约校验 → 写周快照缓存
 *  - 沉默哨兵不写缓存、不算错误；写入失败仍返回本次结果；错误只回分类码 */
export async function requestWeeklyAnnotation(
  config: LlmConfig,
  input: WeeklyAnnotationInput,
  options: ChatOptions = {},
): Promise<WeeklyAnnotationResult> {
  const prompt = buildWeeklyAnnotationPrompt(input);
  const res = await chatCompletion(
    config,
    [
      { role: 'system', content: prompt.system },
      { role: 'user', content: prompt.user },
    ],
    { timeoutMs: 60_000, ...withFastThinking(config, options) },
  );
  if (!res.ok) return { status: 'error', code: res.code };
  const reply = parseWeeklyAnnotationReply(res.text, res.model);
  if (reply.status !== 'ok') return reply;
  const saved = writeWeeklyAnnotation(input, { text: reply.text, model: reply.model ?? undefined });
  const annotation = saved ?? { text: reply.text, at: Date.now(), ...(reply.model ? { model: reply.model } : {}) };
  return { status: 'ok', annotation };
}

/** 认知地图「用大模型解读」：用 buildMapPrompt 限定的高地信息与代表卡片摘录请求 → 校验 JSON → 写本机缓存 */
export async function requestMapInsight(
  config: LlmConfig,
  map: CognitiveMap,
  snippets: ReadonlyMap<string, string>,
  options: ChatOptions = {},
): Promise<LlmTaskResult<MapAiCache>> {
  const prompt = buildMapPrompt(map, snippets);
  const res = await chatCompletion(
    config,
    [
      { role: 'system', content: prompt.system },
      { role: 'user', content: prompt.user },
    ],
    { timeoutMs: 90_000, ...options },
  );
  if (!res.ok) return res;
  const cache = parseLlmMapResponse(res.text, map, res.model);
  if (!cache) return { ok: false, code: 'invalid_output' };
  const saved = writeLlmMap(map, cache);
  return saved ? { ok: true, value: saved } : { ok: false, code: 'invalid_output' };
}