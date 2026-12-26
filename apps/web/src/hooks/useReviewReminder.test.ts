import { describe, expect, it } from 'vitest';
import { reminderChannel } from './useReviewReminder.ts';

describe('每日回顾提醒通道（M103-02）', () => {
  it('macOS 桌面走系统通知，Windows 桌面走应用内轻提示，Web 走浏览器通知权限', () => {
    expect(reminderChannel(true, true)).toBe('native');
    expect(reminderChannel(true, false)).toBe('toast');
    expect(reminderChannel(false, false)).toBe('web');
    expect(reminderChannel(false, true)).toBe('web');
  });
});
