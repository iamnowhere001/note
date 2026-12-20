import { describe, expect, it } from 'vitest';
import { canSubmitCapture, shouldPrefillClipboard } from './captureUtils.ts';

describe('快捷小窗发送与剪贴板预填判定', () => {
  it('只有空草稿才预填剪贴板文本，且同一段剪贴板不重复预填', () => {
    expect(shouldPrefillClipboard('', '复制的一句话', '')).toBe(true);
    expect(shouldPrefillClipboard('  \n ', '  复制的一句话 ', '')).toBe(true);
    expect(shouldPrefillClipboard('已有草稿', '复制的一句话', '')).toBe(false);
    expect(shouldPrefillClipboard('', '   ', '')).toBe(false);
    expect(shouldPrefillClipboard('', '复制的一句话', '复制的一句话')).toBe(false);
  });

  it('纯图片可发送，图片处理中不可发送，空内容不可发送', () => {
    expect(canSubmitCapture('', 1, 0)).toBe(true);
    expect(canSubmitCapture('一句话', 0, 0)).toBe(true);
    expect(canSubmitCapture('一句话', 0, 1)).toBe(false);
    expect(canSubmitCapture('   ', 0, 0)).toBe(false);
    expect(canSubmitCapture('', 0, 0)).toBe(false);
  });
});
