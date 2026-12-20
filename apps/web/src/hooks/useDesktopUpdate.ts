/** 桌面端（macOS）应用内更新：启动/手动检查 → 下载并安装 → 重启即更新。状态放在模块级 store，横幅与设置页共享。 */
import { useEffect, useSyncExternalStore } from 'react';
import { isTauri, tauriInvoke, tauriListen } from '../app/tauri.ts';
import {
  initialUpdateState,
  updateReducer,
  type DesktopUpdateAction,
  type DesktopUpdateInfo,
  type DesktopUpdateState,
} from '../domain/about/update.ts';

const PROGRESS_EVENT = 'note://update-progress';
const listeners = new Set<() => void>();
let state: DesktopUpdateState = initialUpdateState();

function dispatch(action: DesktopUpdateAction): void {
  const next = updateReducer(state, action);
  if (next === state) return;
  state = next;
  for (const notify of listeners) notify();
}

function subscribe(notify: () => void): () => void {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

function getSnapshot(): DesktopUpdateState {
  return state;
}

function inFlight(): boolean {
  return state.phase === 'checking' || state.phase === 'downloading';
}

/**
 * 检查更新。`force=false`（应用启动自动调用）：只在初始/上次检查失败时检查一次；
 * `force=true`（设置页手动点「检查更新」）：下载中/已就绪之外都重新检查。
 */
export async function checkDesktopUpdate(force = false): Promise<void> {
  if (!isTauri() || inFlight()) return;
  if (state.phase === 'downloading' || state.phase === 'ready') return;
  if (!force && state.phase !== 'idle' && !(state.phase === 'error' && state.error === 'check')) return;
  dispatch({ type: 'check-start' });
  try {
    const info = await tauriInvoke<DesktopUpdateInfo | null>('update_check');
    if (info && typeof info.version === 'string' && info.version.length > 0) dispatch({ type: 'check-found', info });
    else dispatch({ type: 'check-none' });
  } catch {
    dispatch({ type: 'check-error' });
  }
}

/** 下载并安装更新（进度事件驱动 downloading 状态；成功后进入 ready 等待重启） */
export async function downloadDesktopUpdate(): Promise<void> {
  if (!isTauri() || state.phase === 'downloading') return;
  if (!(state.phase === 'available' || (state.phase === 'error' && state.error === 'download'))) return;
  dispatch({ type: 'download-start' });
  const unlisten = await tauriListen<{ downloaded?: number; total?: number | null }>(PROGRESS_EVENT, (payload) => {
    if (typeof payload?.downloaded !== 'number') return;
    const total = typeof payload.total === 'number' ? payload.total : null;
    dispatch({ type: 'download-progress', downloaded: payload.downloaded, total });
  });
  try {
    await tauriInvoke('update_download');
    dispatch({ type: 'download-done' });
  } catch {
    dispatch({ type: 'download-error' });
  } finally {
    unlisten();
  }
}

/** 重启应用以运行新版本（macOS 上安装已完成，重启即更新） */
export function restartDesktopUpdate(): void {
  void tauriInvoke('update_restart').catch(() => undefined);
}

export function dismissDesktopUpdate(): void {
  dispatch({ type: 'dismiss' });
}

/** 仅测试用：重置模块级更新状态 */
export function resetDesktopUpdate(): void {
  state = initialUpdateState();
  for (const notify of listeners) notify();
}

export function useDesktopUpdate(): DesktopUpdateState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** 主窗口启动时自动检查一次更新（StrictMode 双调用由状态机去重；非桌面端静默跳过） */
export function useDesktopUpdateStartup(): void {
  useEffect(() => {
    void checkDesktopUpdate();
  }, []);
}