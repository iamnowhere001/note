/** 可选大模型增强的纯逻辑（ADR-0032）：请求体、响应解析、错误分类与宽松 JSON 提取；不联网、不读存储 */
import type { LlmErrorCode } from '../../design/llmCopy.ts';

export type LlmRole = 'system' | 'user' | 'assistant';

export interface LlmMessage {
  role: LlmRole;
  content: string;
}

export interface LlmRequestOptions {
  temperature?: number;
  maxTokens?: number;
  /** 显式开关模型思考模式（仅对支持的端点发送，如 DeepSeek；其它服务商不传） */
  thinking?: boolean;
}

export interface LlmUsage {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

export interface LlmSuccess {
  ok: true;
  text: string;
  model: string | null;
  usage?: LlmUsage;
}

export interface LlmFailure {
  ok: false;
  code: LlmErrorCode;
  status?: number;
}

export type LlmResult = LlmSuccess | LlmFailure;

export interface ChatBody {
  model: string;
  messages: LlmMessage[];
  stream: false;
  temperature?: number;
  max_tokens?: number;
  thinking?: { type: 'enabled' | 'disabled' };
}

export function buildChatBody(
  model: string,
  messages: readonly LlmMessage[],
  options: LlmRequestOptions = {},
): ChatBody {
  const body: ChatBody = {
    model,
    messages: messages.map((message) => ({ role: message.role, content: message.content })),
    stream: false,
  };
  if (options.temperature !== undefined) body.temperature = options.temperature;
  if (options.maxTokens !== undefined) body.max_tokens = options.maxTokens;
  if (options.thinking !== undefined) body.thinking = { type: options.thinking ? 'enabled' : 'disabled' };
  return body;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function parseUsage(raw: unknown): LlmUsage | undefined {
  if (!isRecord(raw)) return undefined;
  const promptTokens = finiteNumber(raw.prompt_tokens);
  const completionTokens = finiteNumber(raw.completion_tokens);
  const totalTokens = finiteNumber(raw.total_tokens);
  if (promptTokens === undefined && completionTokens === undefined && totalTokens === undefined) return undefined;
  return {
    ...(promptTokens !== undefined ? { promptTokens } : {}),
    ...(completionTokens !== undefined ? { completionTokens } : {}),
    ...(totalTokens !== undefined ? { totalTokens } : {}),
  };
}

function messageText(message: Record<string, unknown>): string | null {
  const content = message.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (isRecord(part) && typeof part.text === 'string' ? part.text : ''))
      .join('');
  }
  return null;
}

/** 去掉混在正文里的思考块（<think>…</think> / <thinking>…</thinking>，兼容未闭合的截断思考）；只保留最终回答 */
export function stripReasoningText(text: string): string {
  return text.replace(/<think(?:ing)?>[\s\S]*?(?:<\/think(?:ing)?>|$)/gi, '').trim();
}

/** 解析响应正文：标准 JSON → SSE `data:` 分片（有些网关忽略 stream:false）→ 夹在说明文字里的 JSON 对象；全失败返回 null */
export function parseChatPayload(raw: string): unknown | null {
  const trimmed = raw.replace(/^\uFEFF/, '').trim();
  if (trimmed.length === 0) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    // 继续尝试 SSE 与宽松提取
  }
  const dataLines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith('data:'));
  if (dataLines.length > 0) {
    let text = '';
    let model: string | undefined;
    let finish: string | null = null;
    for (const line of dataLines) {
      const payload = line.slice(5).trim();
      if (payload.length === 0 || payload === '[DONE]') continue;
      try {
        const chunk: unknown = JSON.parse(payload);
        if (!isRecord(chunk) || !Array.isArray(chunk.choices) || chunk.choices.length === 0) continue;
        const choice = chunk.choices[0];
        if (!isRecord(choice)) continue;
        if (typeof chunk.model === 'string' && chunk.model.trim().length > 0) model = chunk.model.trim();
        if (typeof choice.finish_reason === 'string') finish = choice.finish_reason;
        if (isRecord(choice.delta)) {
          const part = messageText(choice.delta);
          if (part) text += part;
        } else if (isRecord(choice.message)) {
          const part = messageText(choice.message);
          if (part) text += part;
        }
      } catch {
        // 跳过坏分片
      }
    }
    if (text.length > 0 || finish !== null) {
      return { model, choices: [{ message: { content: text }, finish_reason: finish }] };
    }
  }
  return extractJsonObject(trimmed);
}

/** 解析 OpenAI 兼容响应：兼容 content 字符串/分段数组、旧式 choices[0].text 与内联思考块；按空正文/截断/坏结构细分错误 */
export function parseChatResponse(data: unknown, fallbackModel: string | null = null): LlmResult {
  if (!isRecord(data)) return { ok: false, code: 'bad_response' };
  const choices = data.choices;
  if (!Array.isArray(choices) || choices.length === 0) return { ok: false, code: 'bad_response' };
  const first = choices[0];
  if (!isRecord(first)) return { ok: false, code: 'bad_response' };
  const rawText =
    isRecord(first.message) && messageText(first.message) !== null
      ? messageText(first.message)
      : typeof first.text === 'string'
        ? first.text
        : null;
  const text = stripReasoningText(rawText ?? '');
  if (text.length === 0) {
    const finishReason = typeof first.finish_reason === 'string' ? first.finish_reason : null;
    return { ok: false, code: finishReason === 'length' ? 'truncated' : 'empty_reply' };
  }
  const model = typeof data.model === 'string' && data.model.trim().length > 0 ? data.model.trim() : fallbackModel;
  const usage = parseUsage(data.usage);
  return usage ? { ok: true, text, model, usage } : { ok: true, text, model };
}

/** HTTP 状态分类：不把服务端原始报错正文透给界面，也不回显任何请求头 */
export function llmHttpError(status: number): LlmFailure {
  if (status === 401 || status === 403) return { ok: false, code: 'auth', status };
  if (status === 429) return { ok: false, code: 'rate_limit', status };
  if (status === 404 || status === 405) return { ok: false, code: 'not_found', status };
  if (status === 400 || status === 413 || status === 422) return { ok: false, code: 'bad_request', status };
  if (status === 408) return { ok: false, code: 'timeout', status };
  if (status >= 500) return { ok: false, code: 'server', status };
  return { ok: false, code: 'http', status };
}

/** 从模型输出里提取第一个完整的 JSON 对象（容忍 ```json 包裹与前后说明文字；字符串内的花括号不影响配对） */
export function extractJsonObject(text: string): Record<string, unknown> | null {
  const start = text.indexOf('{');
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        try {
          const parsed: unknown = JSON.parse(text.slice(start, i + 1));
          return isRecord(parsed) ? parsed : null;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

const WRAPPING_QUOTES: ReadonlyArray<[string, string]> = [
  ['「', '」'],
  ['“', '”'],
  ['"', '"'],
  ["'", "'"],
];

/** 大模型批注归一：取第一行非空文字、去掉项目符号与成对引号、限长；空串返回 null */
export function normalizeGuideText(text: string, maxLength = 300): string | null {
  const firstLine = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  if (!firstLine) return null;
  let line = firstLine.replace(/^[-*•]\s*/, '').trim();
  for (const [open, close] of WRAPPING_QUOTES) {
    if (line.length > 2 * open.length && line.startsWith(open) && line.endsWith(close)) {
      line = line.slice(open.length, line.length - close.length).trim();
      break;
    }
  }
  if (line.length === 0) return null;
  return line.length > maxLength ? line.slice(0, maxLength) : line;
}