/** 可选大模型配置（ADR-0032）：纯函数负责服务商预设、地址归一与合法性校验，不联网、不读存储 */
import { LLM_PROVIDER_PRESETS, llmProviderPreset, type LlmProviderId } from '../../design/llmCopy.ts';

export interface LlmConfig {
  provider: LlmProviderId;
  baseUrl: string;
  model: string;
  apiKey: string;
}

export type LlmConfigField = 'baseUrl' | 'model' | 'apiKey';

export interface LlmValidationResult {
  ok: boolean;
  issues: LlmConfigField[];
}

export const DEFAULT_LLM_PROVIDER: LlmProviderId = 'deepseek';

export function defaultLlmConfig(): LlmConfig {
  const preset = llmProviderPreset(DEFAULT_LLM_PROVIDER);
  return { provider: preset.id, baseUrl: preset.baseUrl, model: preset.model, apiKey: '' };
}

export function toLlmProviderId(value: string): LlmProviderId {
  return LLM_PROVIDER_PRESETS.some((preset) => preset.id === value) ? (value as LlmProviderId) : 'custom';
}

export function normalizeLlmConfig(input: Partial<LlmConfig>): LlmConfig {
  const fallback = defaultLlmConfig();
  return {
    provider: toLlmProviderId(input.provider ?? fallback.provider),
    baseUrl: (input.baseUrl ?? fallback.baseUrl).trim(),
    model: (input.model ?? fallback.model).trim(),
    apiKey: (input.apiKey ?? '').trim(),
  };
}

/** 只有本机回环地址允许 http（本地模型/代理）；其余一律要求 https，避免密钥明文过网 */
export function isLoopbackHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.localhost');
}

export function isLoopbackBaseUrl(baseUrl: string): boolean {
  try {
    return isLoopbackHost(new URL(baseUrl.trim()).hostname);
  } catch {
    return false;
  }
}

export function validateLlmConfig(config: LlmConfig): LlmValidationResult {
  const normalized = normalizeLlmConfig(config);
  const issues: LlmConfigField[] = [];
  let url: URL | null = null;
  try {
    url = new URL(normalized.baseUrl);
  } catch {
    url = null;
  }
  const loopback = url !== null && isLoopbackHost(url.hostname);
  const secure = url !== null && (url.protocol === 'https:' || (url.protocol === 'http:' && loopback));
  if (!url || !secure || url.username.length > 0 || url.password.length > 0) issues.push('baseUrl');
  if (normalized.model.length === 0 || normalized.model.length > 200) issues.push('model');
  if (normalized.apiKey.length === 0 && !loopback) issues.push('apiKey');
  return { ok: issues.length === 0, issues };
}

/** 端点归一：去掉末尾斜杠；已经以 /chat/completions 结尾时不重复拼接；明显不是 http(s) 返回空串 */
export function chatCompletionsUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (trimmed.length === 0) return '';
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
  } catch {
    return '';
  }
  return /\/chat\/completions$/i.test(trimmed) ? trimmed : `${trimmed}/chat/completions`;
}

/** API Key 脱敏展示（设置页说明与以后回显用）；空值返回空串 */
export function maskApiKey(apiKey: string): string {
  const key = apiKey.trim();
  if (key.length === 0) return '';
  if (key.length <= 4) return '••••';
  return `••••••••${key.slice(-4)}`;
}