import { describe, expect, it } from 'vitest';
import { LLM_PROVIDER_PRESETS } from '../../design/llmCopy.ts';
import {
  chatCompletionsUrl,
  defaultLlmConfig,
  isLoopbackBaseUrl,
  isLoopbackHost,
  maskApiKey,
  normalizeLlmConfig,
  toLlmProviderId,
  validateLlmConfig,
  type LlmConfig,
} from './llmConfig.ts';

function cfg(extra: Partial<LlmConfig> = {}): LlmConfig {
  return { provider: 'deepseek', baseUrl: 'https://api.deepseek.com', model: 'deepseek-flash', apiKey: 'test-key', ...extra };
}

describe('可选大模型配置：预设、归一与校验（ADR-0032）', () => {
  it('预设服务商 id 唯一且地址都是 https，默认配置为 DeepSeek 且不带密钥', () => {
    const ids = LLM_PROVIDER_PRESETS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const preset of LLM_PROVIDER_PRESETS) {
      if (preset.id === 'custom') expect(preset.baseUrl).toBe('');
      else expect(preset.baseUrl.startsWith('https://')).toBe(true);
    }
    const def = defaultLlmConfig();
    expect(def.provider).toBe('deepseek');
    expect(def.apiKey).toBe('');
    expect(validateLlmConfig(def).issues).toEqual(['apiKey']);
  });

  it('远程地址必须是 https 且有密钥；本机回环地址可用 http 并允许留空密钥', () => {
    expect(validateLlmConfig(cfg())).toEqual({ ok: true, issues: [] });
    expect(validateLlmConfig(cfg({ apiKey: '' })).issues).toEqual(['apiKey']);
    expect(validateLlmConfig(cfg({ baseUrl: 'http://api.deepseek.com/v1' })).issues).toContain('baseUrl');
    expect(validateLlmConfig(cfg({ baseUrl: 'ftp://example.com/v1' })).issues).toContain('baseUrl');
    expect(validateLlmConfig(cfg({ baseUrl: 'not a url' })).issues).toContain('baseUrl');
    expect(validateLlmConfig(cfg({ baseUrl: 'https://user:pass@example.com/v1' })).issues).toContain('baseUrl');
    expect(validateLlmConfig(cfg({ model: '   ' })).issues).toEqual(['model']);
    expect(validateLlmConfig(cfg({ baseUrl: 'http://localhost:11434/v1', apiKey: '' }))).toEqual({ ok: true, issues: [] });
    expect(validateLlmConfig(cfg({ baseUrl: 'http://127.0.0.1:8000/v1', model: 'local', apiKey: '' }))).toEqual({
      ok: true,
      issues: [],
    });
    expect(validateLlmConfig(cfg({ baseUrl: 'http://192.168.1.5:8000/v1', apiKey: '' })).issues).toContain('baseUrl');
  });

  it('工作目录归一：去首尾空白、未知服务商回退自定义', () => {
    const normalized = normalizeLlmConfig({ provider: 'nope' as never, baseUrl: '  https://x.test/v1 ', model: ' m ', apiKey: ' k ' });
    expect(normalized).toEqual({ provider: 'custom', baseUrl: 'https://x.test/v1', model: 'm', apiKey: 'k' });
    expect(toLlmProviderId('qwen')).toBe('qwen');
    expect(toLlmProviderId('unknown')).toBe('custom');
    expect(isLoopbackHost('localhost')).toBe(true);
    expect(isLoopbackHost('[::1]')).toBe(true);
    expect(isLoopbackHost('api.openai.com')).toBe(false);
    expect(isLoopbackBaseUrl('http://127.0.0.1:11434/v1')).toBe(true);
    expect(isLoopbackBaseUrl('http://10.0.0.2:11434/v1')).toBe(false);
  });

  it('端点归一：去末尾斜杠、不重复拼接 /chat/completions、非法地址返回空串', () => {
    expect(chatCompletionsUrl('https://api.deepseek.com')).toBe('https://api.deepseek.com/chat/completions');
    expect(chatCompletionsUrl('https://api.deepseek.com/v1')).toBe('https://api.deepseek.com/v1/chat/completions');
    expect(chatCompletionsUrl('https://api.deepseek.com/v1/')).toBe('https://api.deepseek.com/v1/chat/completions');
    expect(chatCompletionsUrl('https://api.deepseek.com/v1/chat/completions')).toBe(
      'https://api.deepseek.com/v1/chat/completions',
    );
    expect(chatCompletionsUrl('')).toBe('');
    expect(chatCompletionsUrl('javascript:alert(1)')).toBe('');
  });

  it('API Key 脱敏只露末四位，短 Key 与空值不泄露', () => {
    expect(maskApiKey('')).toBe('');
    expect(maskApiKey('abcd')).toBe('••••');
    expect(maskApiKey('test-key-1234')).toBe('••••••••1234');
  });
});