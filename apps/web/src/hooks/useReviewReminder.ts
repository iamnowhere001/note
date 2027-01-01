/** 每日回顾提醒（v3.0 §3.6 / ADR-0009）：运行时到点 + 启动时补提醒；当天只提醒一次 */
import { useEffect } from 'react';
import { COPY } from '../design/copy.ts';
import { markReviewReminded, readReviewPrefs, reviewReminderDue } from '../domain/review/reviewPrefs.ts';
import { tauriInvoke } from '../app/tauri.ts';
import { runtimePlatform, type RuntimePlatform } from '../app/runtime.ts';
import { getAndroidNotificationPermission } from '../app/androidReview.ts';
import { dateKey } from '../domain/notes/view.ts';

const CHECK_INTERVAL_MS = 30_000;

export type ReminderChannel = 'native' | 'web' | 'toast' | 'android';

/**
 * 纯函数：提醒通道——macOS 桌面走系统通知；Windows / 其他桌面走应用内轻提示；
 * Android 壳到点由原生本地通知（AlarmManager）提醒，应用内只在没给通知权限时回退轻提示（M185-05）；
 * Web 按浏览器 Notification 权限。
 */
export function reminderChannel(platform: RuntimePlatform): ReminderChannel {
  if (platform === 'web') return 'web';
  if (platform === 'macos') return 'native';
  if (platform === 'android') return 'android';
  return 'toast';
}

interface Deps {
  navigate: (hash: string) => void;
  showToast: (message: string, actionLabel?: string, action?: () => void) => void;
}

export function useReviewReminder({ navigate, showToast }: Deps): void {
  useEffect(() => {
    const check = () => {
      const now = Date.now();
      if (!reviewReminderDue(now, readReviewPrefs())) return;
      markReviewReminded(dateKey(now));
      const title = COPY.reviewReminderTitle;
      const body = COPY.reviewReminderBody;
      const fallback = () => showToast(COPY.reviewReminderToast, COPY.reviewGo, () => navigate('#/review'));
      const channel = reminderChannel(runtimePlatform());
      if (channel === 'native') {
        void tauriInvoke('show_notification', { title, body }).catch(fallback);
        return;
      }
      if (channel === 'android') {
        // 到点由原生本地通知提醒；用户没允许通知（或未调度成功）时回退应用内轻提示
        void getAndroidNotificationPermission().then((perm) => {
          if (perm !== 'granted') fallback();
        });
        return;
      }
      if (channel === 'toast') {
        fallback();
        return;
      }
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          new Notification(title, { body });
          return;
        } catch {
          // 部分 WebView 不允许构造通知，回退轻提示
        }
      }
      fallback();
    };
    check();
    const id = window.setInterval(check, CHECK_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [navigate, showToast]);
}
