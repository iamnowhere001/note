/** 可选大模型增强的 React 订阅（M104-04）：总开关 + 任务开关任一变化，正式入口立即出现/隐藏 */
import { useSyncExternalStore } from 'react';
import { readActiveLlmConfig, subscribeLlmPrefs } from '../domain/prefs/llmPrefs.ts';
import { isLlmTaskEnabled, subscribeLlmTaskFlags } from '../domain/ai/taskFlags.ts';
import type { LlmTaskId } from '../domain/ai/taskRegistry.ts';

function subscribeLlmAll(listener: () => void): () => void {
  const offPrefs = subscribeLlmPrefs(listener);
  const offFlags = subscribeLlmTaskFlags(listener);
  return () => {
    offPrefs();
    offFlags();
  };
}

/** 是否已配置完整且打开总开关（未开启时任何功能都不显示大模型入口、也不发请求） */
export function useLlmReady(): boolean {
  return useSyncExternalStore(
    subscribeLlmPrefs,
    () => readActiveLlmConfig() !== null,
    () => false,
  );
}

/** 某个大模型功能是否可用：总开关、配置完整且该项功能开关未关闭 */
export function useLlmTaskReady(taskId: LlmTaskId): boolean {
  return useSyncExternalStore(
    subscribeLlmAll,
    () => readActiveLlmConfig() !== null && isLlmTaskEnabled(taskId),
    () => false,
  );
}