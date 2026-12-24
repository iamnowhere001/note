import { describe, expect, it } from 'vitest';
import { imagePhase, imageRetryable } from './imageState.ts';

describe('图片加载状态机', () => {
  it('有 URL 即就绪，优先于历史错误', () => {
    expect(imagePhase({ url: 'blob:x', error: 'old', blocked: true })).toBe('ready');
    expect(imageRetryable('ready')).toBe(false);
  });

  it('无 URL 时按错误 → 未自动加载 → 加载中归类', () => {
    expect(imagePhase({ url: null, error: 'fail', blocked: false })).toBe('error');
    expect(imagePhase({ url: null, error: null, blocked: true })).toBe('blocked');
    expect(imagePhase({ url: null, error: null, blocked: false })).toBe('loading');
  });

  it('错误与未自动加载可重试，加载中不可重试', () => {
    expect(imageRetryable('error')).toBe(true);
    expect(imageRetryable('blocked')).toBe(true);
    expect(imageRetryable('loading')).toBe(false);
  });
});
