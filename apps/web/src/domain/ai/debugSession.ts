/**
 * 大模型试一试的调试记录（M104-03）：只放内存、最多 20 条、刷新即清；不写 localStorage、不进同步。
 * 每次运行（成功 / 沉默 / 失败）追加一条：时间、任务、模型或沉默、耗时、tokens、状态点。
 */
import type { LlmErrorCode } from '../../design/llmCopy.ts';
import type { LlmRunResult } from './runMeta.ts';
import type { LlmTaskId } from './taskRegistry.ts';

export const LLM_DEBUG_HISTORY_MAX = 20;

export type LlmDebugOutcome = 'ok' | 'silence' | 'error';

export interface LlmDebugRecord {
  id: string;
  /** 运行结束时的本机时间戳（毫秒） */
  at: number;
  taskId: LlmTaskId;
  outcome: LlmDebugOutcome;
  model: string | null;
  elapsedMs: number;
  totalTokens?: number;
  errorCode?: LlmErrorCode;
}

export interface LlmDebugUsage {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

/** 服务商 tokens 总量：优先 total_tokens；只给输入 + 输出时相加；都没有返回 undefined（不自己估算） */
export function usageTotalTokens(usage?: LlmDebugUsage): number | undefined {
  if (!usage) return undefined;
  if (typeof usage.totalTokens === 'number' && Number.isFinite(usage.totalTokens)) return usage.totalTokens;
  if (
    typeof usage.promptTokens === 'number' &&
    Number.isFinite(usage.promptTokens) &&
    typeof usage.completionTokens === 'number' &&
    Number.isFinite(usage.completionTokens)
  ) {
    return usage.promptTokens + usage.completionTokens;
  }
  return undefined;
}

/** 把一次统一运行的返回换成调试记录（含沉默与失败，失败记分类码） */
export function debugRecordFromRun(
  taskId: LlmTaskId,
  result: LlmRunResult<unknown>,
  seq: number,
  at: number,
): LlmDebugRecord {
  const outcome: LlmDebugOutcome = result.ok ? ('silence' in result ? 'silence' : 'ok') : 'error';
  const totalTokens = usageTotalTokens(result.meta.usage);
  return {
    id: `run-${seq}`,
    at,
    taskId,
    outcome,
    model: result.meta.model,
    elapsedMs: result.meta.elapsedMs,
    ...(totalTokens !== undefined ? { totalTokens } : {}),
    ...(result.ok ? {} : { errorCode: result.code }),
  };
}

/** 追加调试记录：最新在前，超过上限丢弃最旧 */
export function appendDebugRecord(
  records: readonly LlmDebugRecord[],
  record: LlmDebugRecord,
  max = LLM_DEBUG_HISTORY_MAX,
): LlmDebugRecord[] {
  const limit = Math.max(1, Math.floor(max));
  return [record, ...records].slice(0, limit);
}