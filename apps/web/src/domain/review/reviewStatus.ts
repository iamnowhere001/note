/** 菜单栏「今日是否已回顾」（M7-05）：只读本地记录，状态变化时把安静的小标记同步给桌面托盘（Web 端无托盘，直接忽略） */
import { subscribeReviewDone, wasReviewDone, type PrefsStorage } from './reviewPrefs.ts';
import { isTauri, tauriInvoke } from '../../app/tauri.ts';
import { dateKey } from '../notes/view.ts';

export function todayReviewed(now: number, storage?: PrefsStorage | null): boolean {
  return wasReviewDone(dateKey(now), storage);
}

/** 通知桌面端托盘：明日/今日状态；只在状态变化时调用，失败静默（托盘未就绪不影响主流程） */
export async function pushReviewStatus(reviewed: boolean): Promise<void> {
  if (!isTauri()) return;
  try {
    await tauriInvoke('set_review_status', { reviewed });
  } catch {
    // 托盘尚未就绪或命令不可用：安静忽略
  }
}

export interface WatchOptions {
  now?: () => number;
  storage?: PrefsStorage | null;
  intervalMs?: number;
}

/** 监听今日回顾状态：启动、跨天（定时器）、回到前台、回顾页标记后都会重新评估；仅在状态变化时回调 */
export function watchTodayReview(onChange: (reviewed: boolean) => void, opts: WatchOptions = {}): () => void {
  const now = opts.now ?? (() => Date.now());
  const intervalMs = opts.intervalMs ?? 60_000;
  let last: boolean | null = null;
  const check = (): void => {
    const done = wasReviewDone(dateKey(now()), opts.storage);
    if (done !== last) {
      last = done;
      onChange(done);
    }
  };
  check();
  const timer = setInterval(check, intervalMs);
  const unsubscribe = subscribeReviewDone(check);
  const doc = typeof document === 'undefined' ? null : document;
  const win = typeof window === 'undefined' ? null : window;
  win?.addEventListener('focus', check);
  doc?.addEventListener('visibilitychange', check);
  return () => {
    clearInterval(timer);
    unsubscribe();
    win?.removeEventListener('focus', check);
    doc?.removeEventListener('visibilitychange', check);
  };
}
