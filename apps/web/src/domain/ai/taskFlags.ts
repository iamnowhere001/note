/** 大模型功能开关（M104-04）：按注册任务粒度控制「正式入口是否渲染」，只存本机、默认全开；关闭不删缓存，
 * 重开后入口按原有缓存键恢复读取。独立频道供入口 hook 与设置页即时订阅。 */
import { defaultPrefStorage, createPrefChannel, type PrefStorage } from '../prefs/localPref.ts';
import { LLM_TASK_IDS, type LlmTaskId } from './taskRegistry.ts';

export const LLM_TASK_FLAGS_KEY = 'note.llm.taskFlags';

export type LlmTaskFlagMap = Record<LlmTaskId, boolean>;

const channel = createPrefChannel();

export function defaultLlmTaskFlags(): LlmTaskFlagMap {
  const flags = {} as LlmTaskFlagMap;
  for (const id of LLM_TASK_IDS) flags[id] = true;
  return flags;
}

/** 读取开关表：缺省、坏 JSON、存储异常一律按默认全开；只保留已注册任务，值为 false 才算关闭 */
export function readLlmTaskFlags(storage: PrefStorage | null = defaultPrefStorage()): LlmTaskFlagMap {
  const flags = defaultLlmTaskFlags();
  if (!storage) return flags;
  try {
    const raw = storage.getItem(LLM_TASK_FLAGS_KEY);
    if (!raw) return flags;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return flags;
    const record = parsed as Record<string, unknown>;
    for (const id of LLM_TASK_IDS) {
      if (record[id] === false) flags[id] = false;
    }
  } catch {
    return defaultLlmTaskFlags();
  }
  return flags;
}

export function isLlmTaskEnabled(taskId: LlmTaskId, storage: PrefStorage | null = defaultPrefStorage()): boolean {
  return readLlmTaskFlags(storage)[taskId] !== false;
}

/** 只写入关闭过的任务，存储内容保持最小；存储不可用时仍通知订阅者 */
export function writeLlmTaskFlag(
  taskId: LlmTaskId,
  enabled: boolean,
  storage: PrefStorage | null = defaultPrefStorage(),
): void {
  const flags = readLlmTaskFlags(storage);
  flags[taskId] = enabled;
  const trimmed: Partial<Record<LlmTaskId, false>> = {};
  for (const id of LLM_TASK_IDS) {
    if (!flags[id]) trimmed[id] = false;
  }
  try {
    storage?.setItem?.(LLM_TASK_FLAGS_KEY, JSON.stringify(trimmed));
  } catch {
    // 存储不可用时保持原状
  }
  channel.notify();
}

export function subscribeLlmTaskFlags(listener: () => void): () => void {
  return channel.subscribe(listener);
}