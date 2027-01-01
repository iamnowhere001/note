import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildReviewReminderPayload,
  getAndroidNotificationPermission,
  requestAndroidNotificationPermission,
  syncAndroidReviewReminder,
  toAndroidPermission,
} from './androidReview.ts';
import { resetRuntimeCache } from './runtime.ts';
import { DEFAULT_REVIEW_PREFS, type ReviewPrefs } from '../domain/review/reviewPrefs.ts';

const invoke = vi.fn();

function stubPlatform(platform: string): void {
  vi.stubGlobal('document', { documentElement: { dataset: platform ? { platform } : {} } });
  vi.stubGlobal('window', { __TAURI_INTERNALS__: { invoke } });
}

const prefs = (patch: Partial<ReviewPrefs> = {}): ReviewPrefs => ({ ...DEFAULT_REVIEW_PREFS, ...patch });

beforeEach(() => {
  invoke.mockReset();
  invoke.mockResolvedValue(null);
  resetRuntimeCache();
});
afterEach(() => {
  vi.unstubAllGlobals();
  resetRuntimeCache();
});

describe('Android 每日回顾本地通知（M185-05）', () => {
  it('偏好 → 调度参数：关闭提醒时 enabled=false 按 21:00 占位；开启按 HH:MM；标题 / 正文 / 渠道名取自文案', () => {
    expect(buildReviewReminderPayload(prefs())).toEqual({
      enabled: false,
      hour: 21,
      minute: 0,
      title: '今天的回顾',
      body: '旧笔记里挑了几条，回来看看。',
      channelName: '每日回顾',
    });
    expect(buildReviewReminderPayload(prefs({ remindAt: '07:05' }))).toMatchObject({
      enabled: true,
      hour: 7,
      minute: 5,
    });
    expect(buildReviewReminderPayload(prefs({ remindAt: '23:59' }))).toMatchObject({
      enabled: true,
      hour: 23,
      minute: 59,
    });
    // 坏值按关闭处理，不会把非法时间传给原生
    expect(buildReviewReminderPayload(prefs({ remindAt: '25:00' }))).toMatchObject({
      enabled: false,
      hour: 21,
      minute: 0,
    });
  });

  it('同步调度：仅 Android 壳发 schedule_review_reminder；关闭提醒也同步（原生侧撤闹钟）', async () => {
    stubPlatform('');
    await syncAndroidReviewReminder(prefs({ remindAt: '21:00' }));
    expect(invoke).not.toHaveBeenCalled();

    stubPlatform('android');
    await syncAndroidReviewReminder(prefs({ remindAt: '08:30' }));
    expect(invoke).toHaveBeenCalledWith('schedule_review_reminder', {
      enabled: true,
      hour: 8,
      minute: 30,
      title: '今天的回顾',
      body: '旧笔记里挑了几条，回来看看。',
      channelName: '每日回顾',
    });
    invoke.mockClear();
    await syncAndroidReviewReminder(prefs());
    expect(invoke).toHaveBeenCalledWith('schedule_review_reminder', expect.objectContaining({ enabled: false }));
  });

  it('通知权限状态收敛：granted / denied / default 原样，未知值按 unsupported；IPC 失败也回退 unsupported', async () => {
    expect(toAndroidPermission('granted')).toBe('granted');
    expect(toAndroidPermission('denied')).toBe('denied');
    expect(toAndroidPermission('default')).toBe('default');
    expect(toAndroidPermission('weird')).toBe('unsupported');
    expect(toAndroidPermission(null)).toBe('unsupported');

    stubPlatform('');
    await expect(getAndroidNotificationPermission()).resolves.toBe('unsupported');
    expect(invoke).not.toHaveBeenCalled();

    stubPlatform('android');
    invoke.mockResolvedValueOnce('granted');
    await expect(getAndroidNotificationPermission()).resolves.toBe('granted');
    expect(invoke).toHaveBeenCalledWith('notification_permission_state', undefined);
    invoke.mockResolvedValueOnce('default');
    await expect(requestAndroidNotificationPermission()).resolves.toBe('default');
    expect(invoke).toHaveBeenCalledWith('request_notification_permission', undefined);
    invoke.mockRejectedValueOnce(new Error('boom'));
    await expect(requestAndroidNotificationPermission()).resolves.toBe('unsupported');
  });
});
