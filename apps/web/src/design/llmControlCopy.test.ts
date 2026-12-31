import { describe, expect, it } from 'vitest';
import {
  LLM_CONTROL_COPY,
  LLM_FEATURE_COPY,
  llmCacheSubtitle,
  llmCacheClearLabel,
  llmConnectionText,
  llmKeyMask,
  llmProfileLabel,
  llmSizeText,
  llmUsageBigText,
  llmUsageDistributionText,
  llmUsageMissingText,
} from './llmControlCopy.ts';

describe('设置 › 智能 · 功能开关与缓存用量文案（M104-04）', () => {
  it('配置摘要：Key 掩码保留末四位、不足四位不泄漏；连接状态含耗时', () => {
    expect(llmKeyMask('sk-1234567c1d')).toBe('••••••••7c1d');
    expect(llmKeyMask('abc')).toBe('••••••••');
    expect(llmKeyMask('  test-key  ')).toBe('••••••••-key');
    expect(llmConnectionText(null)).toBe(LLM_CONTROL_COPY.testNever);
    expect(llmConnectionText({ ok: false, elapsedMs: 500 })).toBe(LLM_CONTROL_COPY.testFailed);
    expect(llmConnectionText({ ok: true, elapsedMs: 1200 })).toBe('连接正常 · 1.2 秒');
    expect(llmConnectionText({ ok: true, elapsedMs: 300 })).toBe('连接正常 · 300 毫秒');
  });

  it('缓存体积与副标题：B / KB 分档，空缓存仍给出规则说明', () => {
    expect(llmSizeText(0)).toBe('0 B');
    expect(llmSizeText(512)).toBe('512 B');
    expect(llmSizeText(1024)).toBe('1.0 KB');
    expect(llmSizeText(8192)).toBe('8.0 KB');
    expect(llmSizeText(204800)).toBe('200 KB');
    expect(llmSizeText(-5)).toBe('0 B');
    expect(llmCacheSubtitle(12, 8192)).toBe('共 12 条 · 8.0 KB；正文改了即失效，最多 100 条。');
  });

  it('用量大字：无 usage 显示未提供；部分缺失追加说明；分布按任务标签拼接', () => {
    expect(llmUsageBigText(0, 0, 0)).toBe('0 次 · 0 tokens');
    expect(llmUsageBigText(27, 18420, 0)).toBe('27 次 · 18,420 tokens');
    expect(llmUsageBigText(3, 0, 3)).toBe('3 次 · tokens 未提供');
    expect(llmUsageBigText(4, 120, 1)).toBe('4 次 · 120 tokens');
    expect(llmUsageMissingText(1, 4)).toBe('另有 1 次未返回 tokens');
    expect(llmUsageMissingText(3, 3)).toBeNull();
    expect(llmUsageMissingText(0, 4)).toBeNull();
    expect(
      llmUsageDistributionText([
        { bucket: 'annotation.single', runs: 18 },
        { bucket: 'debug', runs: 1 },
      ]),
    ).toBe('批注 18 · 调试 1');
    expect(llmUsageDistributionText([])).toBeNull();
  });

  it('缓存清除反馈与读屏名：拉丁字母开头的分类补空格，中文分类不加', () => {
    expect(LLM_CONTROL_COPY.cacheClearedAll(4)).toBe('已清除 4 条 AI 缓存。');
    expect(LLM_CONTROL_COPY.cacheClearedCategory('AI 批注', 1)).toBe('已清除 1 条 AI 批注缓存。');
    expect(LLM_CONTROL_COPY.cacheClearedCategory('对读', 2)).toBe('已清除 2 条对读缓存。');
    expect(LLM_CONTROL_COPY.cacheClearedNone).toBe('没有可清除的 AI 缓存。');
    expect(llmCacheClearLabel('AI 批注')).toBe('清除 AI 批注');
    expect(llmCacheClearLabel('对读')).toBe('清除对读');
  });

  it('已保存模型名称：服务商 · 模型，空模型用占位；删除确认带上名称与密钥提示', () => {
    expect(llmProfileLabel({ provider: 'deepseek', model: 'deepseek-flash' })).toBe('DeepSeek · deepseek-flash');
    expect(llmProfileLabel({ provider: 'custom', model: '  ' })).toBe('自定义（OpenAI 兼容） · 未填模型');
    expect(LLM_CONTROL_COPY.profileDeleteConfirm('DeepSeek · deepseek-flash')).toBe(
      '删除「DeepSeek · deepseek-flash」？已填的 API Key 也会一起清除。',
    );
  });

  it('功能开关文案覆盖全部已注册任务，不遗漏', () => {
    for (const id of ['annotation.single', 'annotation.pair', 'annotation.weekly', 'map.insight'] as const) {
      expect(LLM_FEATURE_COPY[id].name.length).toBeGreaterThan(0);
      expect(LLM_FEATURE_COPY[id].desc.length).toBeGreaterThan(0);
    }
  });
});
