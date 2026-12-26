import { describe, expect, it } from 'vitest';
import {
  LLM_CONTROL_COPY,
  LLM_FEATURE_COPY,
  llmCacheSubtitle,
  llmConnectionText,
  llmKeyMask,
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

  it('功能开关文案覆盖全部已注册任务，不遗漏', () => {
    for (const id of ['annotation.single', 'annotation.pair', 'annotation.weekly', 'map.insight'] as const) {
      expect(LLM_FEATURE_COPY[id].name.length).toBeGreaterThan(0);
      expect(LLM_FEATURE_COPY[id].desc.length).toBeGreaterThan(0);
    }
  });
});