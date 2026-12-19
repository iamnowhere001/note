/** 快捷记录小窗高度：空文本回落到 260，内容变长按行增长，最高 460（与 Rust 侧夹紧一致）。 */
import { describe, expect, it } from 'vitest';
import { CAPTURE_MAX_HEIGHT, CAPTURE_MIN_HEIGHT, captureHeight } from './captureSize.ts';

describe('captureHeight', () => {
  it('空文本或单行内容回落到最小高度 260', () => {
    expect(captureHeight(140, 40)).toBe(CAPTURE_MIN_HEIGHT);
    expect(captureHeight(140, 110)).toBe(CAPTURE_MIN_HEIGHT);
  });

  it('内容超过一屏时按 chrome + 内容高度增长', () => {
    expect(captureHeight(140, 210)).toBe(350);
    expect(captureHeight(150, 200.4)).toBe(350);
  });

  it('内容很长时封顶 460，不超过 Rust 侧上限', () => {
    expect(captureHeight(140, 900)).toBe(CAPTURE_MAX_HEIGHT);
  });

  it('非法数值按 0 处理不产生 NaN', () => {
    expect(captureHeight(Number.NaN, 100)).toBe(CAPTURE_MIN_HEIGHT);
    expect(captureHeight(140, Number.POSITIVE_INFINITY)).toBe(CAPTURE_MIN_HEIGHT);
  });
});