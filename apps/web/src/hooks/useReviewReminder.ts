/** 每日回顾提醒（v3.0 §3.6 / ADR-0009）：运行时到点 + 启动时补提醒；当天只提醒一次 */
import { useEffect } from 'react';
import { COPY } from '../design/copy.ts';
import { markReviewReminded, readReviewPrefs, reviewReminderDue } from '../domain/review/reviewPrefs.ts';
import { tauriInvoke } from '../app/tauri.ts';
import { runtimePlatform, type RuntimePlatform } from '../app/runtime.ts';
import { dateKey } from '../domain/notes/view.ts';

const CHECK_INTERVAL_MS = 30_000;

/**
 * 纯函数：提醒通道——macOS 桌面走系统通知；Windows / 其他桌面与 Android 壳没有原生通知桥（Android 本地通知在 C3），
 * 先走应用内轻提示；Web 按浏览器 Notification 权限。
 */
export function reminderChannel(platform: RuntimePlatform): 'native' | 'web' | 'toast' {
  if (platform === 'web') return 'web';
  if (platform === 'macos') return 'native';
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
