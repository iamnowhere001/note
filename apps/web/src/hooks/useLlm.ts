/** 可选大模型增强的 React 订阅：设置页打开/关闭后，漫步与认知地图的入口立即出现/隐藏 */
import { useSyncExternalStore } from 'react';
import { readActiveLlmConfig, subscribeLlmPrefs } from '../domain/prefs/llmPrefs.ts';

/** 是否已配置完整且打开总开关（未开启时任何功能都不显示大模型入口、也不发请求） */
export function useLlmReady(): boolean {
  return useSyncExternalStore(
    subscribeLlmPrefs,
    () => readActiveLlmConfig() !== null,
    () => false,
  );
}