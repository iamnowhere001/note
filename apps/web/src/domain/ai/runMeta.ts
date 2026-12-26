/**
 * 大模型统一任务运行的元信息（M104-02）：任务 id、模型、耗时、用量、缓存命中与字数。
 * 纯类型与纯工具，不联网、不读存储；统一执行在 api/llm.ts 的 runLlmTask。
 */
import type { LlmErrorCode } from '../../design/llmCopy.ts';
import type { LlmUsage } from './llm.ts';
import type { LlmTaskId } from './taskRegistry.ts';

export interface LlmRunMeta {
  taskId: LlmTaskId;
  /** 本次应答使用的模型名；失败、缓存无模型或未知任务为 null */
  model: string | null;
  /** 网络请求耗时（毫秒，四舍五入）；缓存命中或未发请求为 0 */
  elapsedMs: number;
  /** 服务商返回的 token 用量（仅成功时可能带） */
  usage?: LlmUsage;
  /** 是否直接命中本机缓存（未发请求） */
  cached: boolean;
  /** 实际发出的 system + user 字符数 */
  promptChars: number;
  /** 模型原始回复字符数；失败为 0，缓存命中为缓存正文长度 */
  replyChars: number;
  /** 失败时的分类码（与结果 code 同一来源） */
  errorCode?: LlmErrorCode;
}

export type LlmRunResult<T> =
  | { ok: true; value: T; meta: LlmRunMeta }
  | { ok: true; silence: true; meta: LlmRunMeta }
  | { ok: false; code: LlmErrorCode; meta: LlmRunMeta };

/** 单调时钟（毫秒）：优先 performance.now，缺失时退回 Date.now */
export function monotonicMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
}

/** 自 start 起的正耗时（毫秒，四舍五入；异常时钟归零） */
export function elapsedSince(start: number): number {
  const delta = monotonicMs() - start;
  return Number.isFinite(delta) && delta > 0 ? Math.round(delta) : 0;
}

/** 实际发出的提示字符数：system + user */
export function promptCharsOf(prompt: { system: string; user: string }): number {
  return prompt.system.length + prompt.user.length;
}

export interface LlmRunMetaInput {
  taskId: LlmTaskId;
  model?: string | null;
  elapsedMs?: number;
  usage?: LlmUsage;
  cached?: boolean;
  promptChars: number;
  replyChars: number;
  errorCode?: LlmErrorCode;
}

/** 构造运行元信息：只保留有值的可选字段，保证对象形状稳定可断言 */
export function makeRunMeta(input: LlmRunMetaInput): LlmRunMeta {
  return {
    taskId: input.taskId,
    model: input.model ?? null,
    elapsedMs: input.elapsedMs ?? 0,
    ...(input.usage ? { usage: input.usage } : {}),
    cached: input.cached === true,
    promptChars: input.promptChars,
    replyChars: input.replyChars,
    ...(input.errorCode ? { errorCode: input.errorCode } : {}),
  };
}