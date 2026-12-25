/** 可选大模型增强的设备本地偏好（ADR-0032）：只存 localStorage，默认关闭，不随同步/备份离开本机 */
import type { LlmProviderId } from '../../design/llmCopy.ts';
import { defaultLlmConfig, normalizeLlmConfig, toLlmProviderId, validateLlmConfig, type LlmConfig } from '../ai/llmConfig.ts';
import { createLocalFlag, createPrefChannel, defaultPrefStorage, type PrefStorage } from './localPref.ts';

const ENABLED_KEY = 'note.llm.enabled';
const PROVIDER_KEY = 'note.llm.provider';
const BASE_URL_KEY = 'note.llm.baseUrl';
const MODEL_KEY = 'note.llm.model';
const API_KEY_KEY = 'note.llm.apiKey';

export type LlmStorage = PrefStorage;

export interface LlmPrefs {
  enabled: boolean;
  config: LlmConfig;
}

const channel = createPrefChannel();
const enabledFlag = createLocalFlag(ENABLED_KEY, false, channel);

/** 默认关闭：只有明确存了 'on' 才开启；坏值与存储异常一律按关闭处理 */
export function readLlmEnabled(storage: LlmStorage | null = defaultPrefStorage()): boolean {
  return enabledFlag.read(storage);
}

export function writeLlmEnabled(enabled: boolean, storage: LlmStorage | null = defaultPrefStorage()): void {
  enabledFlag.write(enabled, storage);
}

export function readLlmConfig(storage: LlmStorage | null = defaultPrefStorage()): LlmConfig {
  const fallback = defaultLlmConfig();
  try {
    const provider: LlmProviderId = toLlmProviderId(storage?.getItem(PROVIDER_KEY) ?? fallback.provider);
    return normalizeLlmConfig({
      provider,
      baseUrl: storage?.getItem(BASE_URL_KEY) ?? fallback.baseUrl,
      model: storage?.getItem(MODEL_KEY) ?? fallback.model,
      apiKey: storage?.getItem(API_KEY_KEY) ?? '',
    });
  } catch {
    return fallback;
  }
}

export function writeLlmConfig(config: LlmConfig, storage: LlmStorage | null = defaultPrefStorage()): void {
  const normalized = normalizeLlmConfig(config);
  try {
    storage?.setItem?.(PROVIDER_KEY, normalized.provider);
    storage?.setItem?.(BASE_URL_KEY, normalized.baseUrl);
    storage?.setItem?.(MODEL_KEY, normalized.model);
    storage?.setItem?.(API_KEY_KEY, normalized.apiKey);
  } catch {
    // 存储不可用时忽略写入
  }
  channel.notify();
}

/** 清除全部大模型配置（包括 API Key）并把开关关掉 */
export function clearLlmConfig(storage: LlmStorage | null = defaultPrefStorage()): void {
  try {
    storage?.removeItem?.(ENABLED_KEY);
    storage?.removeItem?.(PROVIDER_KEY);
    storage?.removeItem?.(BASE_URL_KEY);
    storage?.removeItem?.(MODEL_KEY);
    storage?.removeItem?.(API_KEY_KEY);
  } catch {
    // 存储不可用时保持原状
  }
  channel.notify();
}

export function readLlmPrefs(storage: LlmStorage | null = defaultPrefStorage()): LlmPrefs {
  return { enabled: readLlmEnabled(storage), config: readLlmConfig(storage) };
}

/** 功能调用前的唯一闸门：必须开关为开且配置通过校验，否则返回 null（绝不发请求） */
export function readActiveLlmConfig(storage: LlmStorage | null = defaultPrefStorage()): LlmConfig | null {
  if (!readLlmEnabled(storage)) return null;
  const config = readLlmConfig(storage);
  return validateLlmConfig(config).ok ? config : null;
}

/** 订阅大模型配置变化（设置页、漫步与地图入口即时响应开关） */
export function subscribeLlmPrefs(listener: () => void): () => void {
  return channel.subscribe(listener);
}