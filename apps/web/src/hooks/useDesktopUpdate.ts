/**
 * 桌面端（macOS）应用内更新：启动/回到前台/手动检查 → 下载并安装 → 重启即更新。
 * 状态放在模块级 store，横幅与设置页共享；所有中文文案由组件从 copy 取，这里只做 IPC 与状态流转。
 */
import { useEffect, useSyncExternalStore } from 'react';
import { tauriInvoke, tauriListen } from '../app/tauri.ts';
import { runtimeCapabilities } from '../app/runtime.ts';
import { readAutoCheckUpdates } from '../domain/prefs/networkPrefs.ts';
import {
  initialUpdateState,
  toUpdateErrorCode,
  updateReducer,
  type DesktopUpdateAction,
  type DesktopUpdateInfo,
  type DesktopUpdateState,
  type InstalledNotice,
} from '../domain/about/update.ts';

const PROGRESS_EVENT = 'note://update-progress';
/** 启动后延迟检查：让首屏渲染与本地库初始化先完成 */
export const STARTUP_CHECK_DELAY_MS = 1200;
/** 回到前台 / 长时间运行时的自动复查间隔（上次检查失败也按此节流重试） */
export const RECHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;
const LAST_CHECK_KEY = 'note.update.lastCheckAt';
const PENDING_KEY = 'note.update.pending';

interface ProgressPayload {
  downloaded?: number;
  total?: number | null;
  stage?: string;
}

interface DownloadOutcome {
  status?: 'installed' | 'upToDate' | 'cancelled';
  version?: string;
}

function readStoredNumber(key: string): number | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // 无痕/禁用存储时静默降级：只影响「上次检查时间」与更新后确认提示
  }
}

function rememberCheck(at: number): void {
  writeStored(LAST_CHECK_KEY, String(at));
}

function writePendingInstall(notice: InstalledNotice): void {
  try {
    writeStored(PENDING_KEY, JSON.stringify(notice));
  } catch {
    // 忽略序列化异常（字段均为字符串，正常不会发生）
  }
}

/** 启动时消费重启前写入的待确认版本：只在当前版本正好是目标版本时提示一次 */
function consumeInstalledNotice(): void {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(PENDING_KEY);
  } catch {
    return;
  }
  if (!raw) return;
  writeStored(PENDING_KEY, null);
  try {
    const parsed = JSON.parse(raw) as Partial<InstalledNotice> | null;
    if (!parsed || typeof parsed.version !== 'string' || parsed.version !== __NOTE_VERSION__) return;
    dispatch({
      type: 'installed-detected',
      notice: {
        version: parsed.version,
        from: typeof parsed.from === 'string' ? parsed.from : null,
        notes: typeof parsed.notes === 'string' ? parsed.notes : null,
      },
    });
  } catch {
    // 损坏的本地标记直接丢弃
  }
}

const listeners = new Set<() => void>();
let state: DesktopUpdateState = { ...initialUpdateState(), checkedAt: readStoredNumber(LAST_CHECK_KEY) };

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

/**
 * 检查更新。`force=false`（启动/打开设置时自动调用）：只在初始 idle 时检查一次；
 * `force=true`（手动点「检查更新」或定时复查）：检查中/下载中/安装中/已就绪之外都重新检查；
 * 已是 available 时重新检查不会清空已发现的版本（失败自动回退 available）。
 */
export async function checkDesktopUpdate(force = false): Promise<void> {
  if (!runtimeCapabilities().updater) return;
  if (
    state.phase === 'checking' ||
    state.phase === 'downloading' ||
    state.phase === 'installing' ||
    state.phase === 'ready'
  ) {
    return;
  }
  if (!force && state.phase !== 'idle') return;
  dispatch({ type: 'check-start' });
  try {
    const info = await tauriInvoke<DesktopUpdateInfo | null>('update_check');
    const at = Date.now();
    rememberCheck(at);
    if (info && typeof info.version === 'string' && info.version.length > 0) {
      dispatch({ type: 'check-found', info, at });
    } else {
      dispatch({ type: 'check-none', at });
    }
  } catch (err) {
    const at = Date.now();
    rememberCheck(at);
    dispatch({ type: 'check-error', code: toUpdateErrorCode(err), at });
  }
}

/** 下载并安装更新：进度事件驱动 downloading/installing，成功后进入 ready 等待重启；失败按错误分类进入 error */
export async function downloadDesktopUpdate(): Promise<void> {
  if (!runtimeCapabilities().updater) return;
  const retryable = state.phase === 'available' || (state.phase === 'error' && state.error?.stage === 'download');
  if (!retryable || !state.version) return;
  const version = state.version;
  const notes = state.notes;
  dispatch({ type: 'download-start', at: Date.now() });
  const unlisten = await tauriListen<ProgressPayload>(PROGRESS_EVENT, (payload) => {
    if (!payload || typeof payload !== 'object') return;
    if (payload.stage === 'installing') {
      dispatch({ type: 'install-start' });
      return;
    }
    if (typeof payload.downloaded !== 'number') return;
    const total = typeof payload.total === 'number' ? payload.total : null;
    dispatch({ type: 'download-progress', downloaded: payload.downloaded, total, at: Date.now() });
  });
  try {
    const outcome = await tauriInvoke<DownloadOutcome>('update_download');
    if (outcome?.status === 'installed') {
      const installedVersion = typeof outcome.version === 'string' && outcome.version ? outcome.version : version;
      // 安装完成后立即写入待确认版本：无论用户点「立即重启」还是之后正常退出，下次启动都能显示「已更新到 vX」
      writePendingInstall({ version: installedVersion, from: __NOTE_VERSION__, notes });
      dispatch({ type: 'download-done', version: installedVersion });
    } else if (outcome?.status === 'cancelled') {
      dispatch({ type: 'download-cancelled' });
    } else if (outcome?.status === 'upToDate') {
      const at = Date.now();
      rememberCheck(at);
      dispatch({ type: 'download-up-to-date', at });
    } else {
      dispatch({ type: 'download-error', code: 'unknown' });
    }
  } catch (err) {
    dispatch({ type: 'download-error', code: toUpdateErrorCode(err) });
  } finally {
    unlisten();
  }
}

/** 请求取消下载：不立即改阶段，等后端中止任务并返回 cancelled 后再回到 available（避免与完成竞态） */
export function cancelDesktopUpdate(): void {
  if (!runtimeCapabilities().updater || state.phase !== 'downloading' || state.cancelling) return;
  dispatch({ type: 'cancel-request' });
  void tauriInvoke<boolean>('update_cancel').catch(() => {
    if (state.phase === 'downloading') dispatch({ type: 'cancel-reset' });
  });
}

/** 重启应用以运行新版本（macOS 上安装已完成，重启即更新） */
export function restartDesktopUpdate(): void {
  void tauriInvoke('update_restart').catch(() => undefined);
}

export function dismissDesktopUpdate(): void {
  dispatch({ type: 'dismiss' });
}

export function dismissInstalledNotice(): void {
  dispatch({ type: 'installed-dismiss' });
}

/** 仅测试用：重置模块级更新状态 */
export function resetDesktopUpdate(): void {
  state = initialUpdateState();
  for (const notify of listeners) notify();
}

export function useDesktopUpdate(): DesktopUpdateState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/**
 * 主窗口启动时挂载：
 * - 先消费重启前写入的「已更新」标记；
 * - 延迟启动检查（避免和首屏/本地库初始化抢资源）；
 * - 回到前台或长时间运行时，距上次检查超过 4 小时且没有待处理更新时自动复查；
 *   设置 › 网络与隐私 关闭「自动检查更新」后以上自动检查全部跳过。
 * StrictMode 双调用由 cleanup 与状态机去重。
 */
export function useDesktopUpdateStartup(): void {
  useEffect(() => startDesktopUpdateWatcher(), []);
}

/** 启动更新监听（无更新能力的环境返回空清理函数；抽出便于单测 Android 门控） */
export function startDesktopUpdateWatcher(): () => void {
  if (!runtimeCapabilities().updater) return () => undefined;
  consumeInstalledNotice();
  let disposed = false;
  const recheckIfDue = () => {
    if (disposed || !readAutoCheckUpdates()) return;
    const last = readStoredNumber(LAST_CHECK_KEY);
    if (last !== null && Date.now() - last < RECHECK_INTERVAL_MS) return;
    void checkDesktopUpdate(true);
  };
  const canAutoRecheck = () =>
    state.phase === 'idle' || state.phase === 'latest' || (state.phase === 'error' && state.error?.stage === 'check');
  // 设置 › 网络与隐私 关闭「自动检查更新」后：启动、回到前台与定时复查都不再请求更新源（手动检查仍可用）
  const startupTimer = window.setTimeout(() => {
    if (!disposed && readAutoCheckUpdates()) void checkDesktopUpdate();
  }, STARTUP_CHECK_DELAY_MS);
  const interval = window.setInterval(() => {
    if (canAutoRecheck()) recheckIfDue();
  }, RECHECK_INTERVAL_MS);
  const onVisible = () => {
    if (document.visibilityState === 'visible' && canAutoRecheck()) recheckIfDue();
  };
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    disposed = true;
    window.clearTimeout(startupTimer);
    window.clearInterval(interval);
    document.removeEventListener('visibilitychange', onVisible);
  };
}
