import { describe, expect, it } from 'vitest';
import { ANDROID_INITIAL_SYNC_DELAY_MS, initialAutoSyncDelay, isEditingElement, shouldSkipPollSync } from './pacing.ts';

describe('Android 后台节奏（M186-01）', () => {
  it('首启同步：Android 延迟到首屏之后，Web / 桌面立即', () => {
    expect(initialAutoSyncDelay('android')).toBe(ANDROID_INITIAL_SYNC_DELAY_MS);
    expect(ANDROID_INITIAL_SYNC_DELAY_MS).toBeGreaterThan(0);
    expect(initialAutoSyncDelay('web')).toBe(0);
    expect(initialAutoSyncDelay('macos')).toBe(0);
    expect(initialAutoSyncDelay('windows')).toBe(0);
  });

  it('输入焦点判定覆盖输入框 / 文本域 / 下拉框 / contenteditable', () => {
    expect(isEditingElement('INPUT', false)).toBe(true);
    expect(isEditingElement('textarea', false)).toBe(true);
    expect(isEditingElement('SELECT', false)).toBe(true);
    expect(isEditingElement('div', true)).toBe(true);
    expect(isEditingElement('BUTTON', false)).toBe(false);
    expect(isEditingElement('DIV', false)).toBe(false);
  });

  it('轮询同步只在 Android + 输入中跳过，其它平台与场景不跳过', () => {
    expect(shouldSkipPollSync('android', 'TEXTAREA', false)).toBe(true);
    expect(shouldSkipPollSync('android', 'DIV', true)).toBe(true);
    expect(shouldSkipPollSync('android', 'BUTTON', false)).toBe(false);
    expect(shouldSkipPollSync('web', 'TEXTAREA', false)).toBe(false);
    expect(shouldSkipPollSync('macos', 'DIV', true)).toBe(false);
  });
});
