/**
 * Android 每日回顾本地通知（M185-05）：回顾偏好 → 原生调度参数（schedule_review_reminder），
 * 以及 Android 13+ 通知权限的查询 / 请求。仅 Android 壳发 IPC；失败静默，不影响记录。
 */
import { COPY } from '../design/copy.ts';
import { parseRemindAt, readReviewPrefs, type ReviewPrefs } from '../domain/review/reviewPrefs.ts';
import { runtimeCapabilities } from './runtime.ts';
import { tauriInvoke } from './tauri.ts';

export type AndroidNotificationPermission = 'granted' | 'denied' | 'default' | 'unsupported';

export interface ReviewReminderPayload {
  enabled: boolean;
  hour: number;
  minute: number;
  title: string;
  body: string;
  channelName: string;
}

/** 纯函数：回顾偏好 → schedule_review_reminder 参数（关闭时按 21:00 占位，原生侧只看 enabled） */
export function buildReviewReminderPayload(prefs: ReviewPrefs): ReviewReminderPayload {
  const time = parseRemindAt(prefs.remindAt);
  return {
    enabled: time !== null,
    hour: time?.hour ?? 21,
    minute: time?.minute ?? 0,
    title: COPY.reviewReminderTitle,
    body: COPY.reviewReminderBody,
    channelName: COPY.androidReviewChannelName,
  };
}

/** 纯函数：原生权限状态收敛到四种值，未知值按 unsupported（回退应用内轻提示） */
export function toAndroidPermission(raw: unknown): AndroidNotificationPermission {
  return raw === 'granted' || raw === 'denied' || raw === 'default' ? raw : 'unsupported';
}

/** 把提醒偏好同步到原生闹钟 / 通知（仅 Android 壳发 IPC；失败静默） */
export function syncAndroidReviewReminder(prefs: ReviewPrefs = readReviewPrefs()): Promise<void> {
  if (!runtimeCapabilities().androidShell) return Promise.resolve();
  return tauriInvoke<void>('schedule_review_reminder', { ...buildReviewReminderPayload(prefs) }).catch(() => undefined);
}

export async function getAndroidNotificationPermission(): Promise<AndroidNotificationPermission> {
  if (!runtimeCapabilities().androidShell) return 'unsupported';
  try {
    return toAndroidPermission(await tauriInvoke<unknown>('notification_permission_state'));
  } catch {
    return 'unsupported';
  }
}

export async function requestAndroidNotificationPermission(): Promise<AndroidNotificationPermission> {
  if (!runtimeCapabilities().androidShell) return 'unsupported';
  try {
    return toAndroidPermission(await tauriInvoke<unknown>('request_notification_permission'));
  } catch {
    return 'unsupported';
  }
}
