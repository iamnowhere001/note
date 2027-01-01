import { describe, expect, it } from 'vitest';
import { reminderChannel } from './useReviewReminder.ts';

describe('每日回顾提醒通道（M103-02 / M185-03 / M185-05）', () => {
  it('macOS 走系统通知，Windows/其他桌面走应用内轻提示，Android 走原生本地通知，Web 走浏览器通知权限', () => {
    expect(reminderChannel('macos')).toBe('native');
    expect(reminderChannel('windows')).toBe('toast');
    expect(reminderChannel('other')).toBe('toast');
    expect(reminderChannel('android')).toBe('android');
    expect(reminderChannel('web')).toBe('web');
  });
});
