import { describe, expect, it } from 'vitest';
import {
  LLM_COPY,
  LLM_PROBE_PROMPT,
  LLM_PROVIDER_PRESETS,
  llmCacheCleared,
  llmErrorText,
  llmIssueText,
  llmMissingHint,
  llmProviderPreset,
  llmTestOk,
  type LlmErrorCode,
} from './llmCopy.ts';

describe('可选大模型增强文案（ADR-0032）', () => {
  it('服务商预设可查，未知 id 回退自定义；DeepSeek 预填最新官方地址与 deepseek-flash', () => {
    const deepseek = llmProviderPreset('deepseek');
    expect(deepseek.label).toBe('DeepSeek');
    expect(deepseek.baseUrl).toBe('https://api.deepseek.com');
    expect(deepseek.model).toBe('deepseek-flash');
    expect(deepseek.models).toContain('deepseek-flash');
    expect(deepseek.models).toContain('deepseek-v4-pro');
    expect(deepseek.keyUrl).toBe('https://platform.deepseek.com/api_keys');
    expect(llmProviderPreset('unknown').id).toBe('custom');
    expect(llmProviderPreset('unknown').models).toEqual([]);
    expect(LLM_PROVIDER_PRESETS.some((p) => p.id === 'custom')).toBe(true);
    for (const preset of LLM_PROVIDER_PRESETS) {
      if (preset.id === 'custom') continue;
      expect(preset.models).toContain(preset.model);
    }
  });

  it('所有错误分类都有用户可读文案，不含技术状态码', () => {
    const codes: LlmErrorCode[] = [
      'off',
      'config',
      'auth',
      'rate_limit',
      'not_found',
      'bad_request',
      'server',
      'http',
      'network',
      'timeout',
      'bad_response',
      'truncated',
      'empty_reply',
      'invalid_output',
    ];
    for (const code of codes) {
      const text = llmErrorText(code);
      expect(text.length).toBeGreaterThan(0);
      expect(text).not.toMatch(/\b[45]\d\d\b/);
    }
    expect(llmErrorText('auth')).toBe(LLM_COPY.llmErrAuth);
  });

  it('表单提示、测试结果与清理反馈拼装正确', () => {
    expect(llmIssueText('baseUrl')).toContain('https://');
    expect(llmIssueText('model')).toContain('模型');
    expect(llmIssueText('apiKey')).toContain('API Key');
    expect(llmTestOk('deepseek-flash')).toBe('连接正常：deepseek-flash。');
    expect(llmTestOk(null)).toBe('连接正常。');
    expect(llmTestOk('deepseek-flash', 420)).toBe('连接正常：deepseek-flash（420 毫秒）');
    expect(llmTestOk('deepseek-flash', 1250)).toBe('连接正常：deepseek-flash（1.3 秒）');
    expect(llmCacheCleared(2)).toContain('2 条');
    expect(llmCacheCleared(0)).toContain('没有');
    expect(LLM_PROBE_PROMPT.user).toContain('连接正常');
  });

  it('文案只描述默认关闭与最少片段，不出现成功类 Toast', () => {
    for (const text of Object.values(LLM_COPY)) {
      expect(text).not.toMatch(/保存成功|同步成功/);
    }
    expect(LLM_COPY.llmDesc).toContain('不开启就不会发出任何外部请求');
    expect(LLM_COPY.llmPrivacyNote).toContain('确认发送预览后');
    expect(LLM_COPY.llmPrivacyNote).toContain('不同步、不进备份');
    expect(llmMissingHint(['API Key'])).toContain('还差：API Key');
    expect(llmMissingHint([])).toBe(LLM_COPY.llmEnableHint);
  });
});