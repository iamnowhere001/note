/**
 * Android 壳 GitHub 更新检查（M185-05）：拉最新 Release 比版本号（`judgeUpdate`），
 * 状态放在模块级 store，供顶部横幅与设置 › 关于共享；失败静默（unknown），不打断记录。
 */
import { useEffect, useSyncExternalStore } from 'react';
import { fetchLatestRelease, type LatestRelease } from '../api/githubRelease.ts';
import { runtimeCapabilities } from '../app/runtime.ts';
import { judgeUpdate } from '../domain/about/update.ts';
import { readAutoCheckUpdates } from '../domain/prefs/networkPrefs.ts';

export type AndroidUpdatePhase = 'idle' | 'checking' | 'latest' | 'available' | 'unknown';

export interface AndroidUpdateState {
  phase: AndroidUpdatePhase;
  latest: LatestRelease | null;
  checkedAt: number | null;
  dismissed: boolean;
}

/** 启动延迟检查：让首屏与本地库先就绪（网络不通时也晚点再碰） */
export const ANDROID_UPDATE_CHECK_DELAY_MS = 1500;
export const ANDROID_UPDATE_RECHECK_MS = 4 * 60 * 60 * 1000;

const emptyState = (): AndroidUpdateState => ({ phase: 'idle', latest: null, checkedAt: null, dismissed: false });
const listeners = new Set<() => void>();
let state: AndroidUpdateState = emptyState();

function publish(next: AndroidUpdateState): void {
  state = next;
  for (const notify of listeners) notify();
}

/** 检查更新（仅 Android 壳发网络请求）：force=false 只在 idle 时检查一次；force=true 重新检查 */
export async function checkAndroidUpdate(force = false): Promise<void> {
  if (!runtimeCapabilities().androidShell) return;
  if (state.phase === 'checking') return;
  if (!force && state.phase !== 'idle') return;
  publish({ ...state, phase: 'checking' });
  const latest = await fetchLatestRelease();
  const at = Date.now();
  if (!latest) {
    publish({ ...state, phase: 'unknown', checkedAt: at });
    return;
  }
  const verdict = judgeUpdate(__NOTE_VERSION__, latest.version);
  publish({
    ...state,
    phase: verdict === 'available' ? 'available' : 'latest',
    latest,
    checkedAt: at,
    dismissed: verdict === 'available' ? state.dismissed : false,
  });
}

/** 横幅「先不用」：本次运行不再展示，关于页入口仍在 */
export function dismissAndroidUpdate(): void {
  if (state.phase === 'available') publish({ ...state, dismissed: true });
}

/** 仅测试用：重置模块级状态 */
export function resetAndroidUpdate(): void {
  state = emptyState();
  for (const notify of listeners) notify();
}

function subscribe(notify: () => void): () => void {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

function getSnapshot(): AndroidUpdateState {
  return state;
}

/** 当前更新状态（供横幅 / 关于页之外的单测与诊断读取） */
export function androidUpdateSnapshot(): AndroidUpdateState {
  return state;
}

export function useAndroidUpdate(): AndroidUpdateState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/**
 * 启动更新检查（仅 Android 壳）：延迟首查；回到前台或长时间运行距上次检查超过 4h 才复查；
 * 「设置 › 网络与隐私」关闭自动检查更新后全部跳过（手动检查仍可用）。
 */
export function startAndroidUpdateWatcher(): () => void {
  if (!runtimeCapabilities().androidShell) return () => undefined;
  const canAutoCheck = () =>
    state.phase === 'idle' || state.phase === 'unknown' || state.phase === 'latest' || state.phase === 'available';
  const recheckIfDue = () => {
    if (!readAutoCheckUpdates() || !canAutoCheck()) return;
    if (state.checkedAt !== null && Date.now() - state.checkedAt < ANDROID_UPDATE_RECHECK_MS) return;
    void checkAndroidUpdate(true);
  };
  const timer = window.setTimeout(() => {
    if (readAutoCheckUpdates() && state.phase === 'idle') void checkAndroidUpdate();
  }, ANDROID_UPDATE_CHECK_DELAY_MS);
  const interval = window.setInterval(recheckIfDue, ANDROID_UPDATE_RECHECK_MS);
  const onVisible = () => {
    if (document.visibilityState === 'visible') recheckIfDue();
  };
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    window.clearTimeout(timer);
    window.clearInterval(interval);
    document.removeEventListener('visibilitychange', onVisible);
  };
}

export function useAndroidUpdateStartup(): void {
  useEffect(() => startAndroidUpdateWatcher(), []);
}
