/** 检查更新（纯函数与平台判定）：只有桌面端与移动端有版本更新，网页版刷新即是部署的最新版本 */
import { compareVersions } from '../../design/settingsCopy.ts';

export type UpdateVerdict = 'latest' | 'available';

/** 当前版本与最新版本比较：远端更高提示有新版本，否则视为已是最新 */
export function judgeUpdate(current: string, latest: string): UpdateVerdict {
  return compareVersions(latest, current) > 0 ? 'available' : 'latest';
}

/** 是否移动端客户端：手机/平板 UA，或触屏粗指针且处于窄屏布局 */
export function isMobileClient(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  if (/Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(navigator.userAgent)) return true;
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return coarse && window.innerWidth <= 767;
}

/** 桌面端应用内更新状态机（Rust `update_*` 命令的结果映射；纯函数，便于单测） */
export type DesktopUpdatePhase = 'idle' | 'checking' | 'latest' | 'available' | 'downloading' | 'ready' | 'error';
export type UpdateErrorKind = 'check' | 'download';

export interface DesktopUpdateInfo {
  currentVersion: string;
  version: string;
  notes?: string | null;
}

export interface DesktopUpdateState {
  phase: DesktopUpdatePhase;
  /** 发现的（或正在下载/待重启的）新版本号 */
  version: string | null;
  notes: string | null;
  downloaded: number;
  total: number | null;
  error: UpdateErrorKind | null;
  /** 用户点了「稍后」：本轮不再显示横幅；发现新版本或重新下载时复位 */
  dismissed: boolean;
}

export type DesktopUpdateAction =
  | { type: 'check-start' }
  | { type: 'check-none' }
  | { type: 'check-found'; info: DesktopUpdateInfo }
  | { type: 'check-error' }
  | { type: 'download-start' }
  | { type: 'download-progress'; downloaded: number; total: number | null }
  | { type: 'download-done' }
  | { type: 'download-error' }
  | { type: 'dismiss' };

export function initialUpdateState(): DesktopUpdateState {
  return { phase: 'idle', version: null, notes: null, downloaded: 0, total: null, error: null, dismissed: false };
}

export function updateReducer(state: DesktopUpdateState, action: DesktopUpdateAction): DesktopUpdateState {
  switch (action.type) {
    case 'check-start':
      // 下载中/已就绪时不允许被重新检查覆盖
      if (state.phase === 'downloading' || state.phase === 'ready') return state;
      return { ...state, phase: 'checking', version: null, notes: null, downloaded: 0, total: null, error: null, dismissed: false };
    case 'check-none':
      if (state.phase !== 'checking') return state;
      return { ...state, phase: 'latest', version: null, notes: null, error: null };
    case 'check-found':
      if (state.phase === 'downloading' || state.phase === 'ready') return state;
      return {
        ...state,
        phase: 'available',
        version: action.info.version,
        notes: action.info.notes ?? null,
        downloaded: 0,
        total: null,
        error: null,
        dismissed: false,
      };
    case 'check-error':
      if (state.phase !== 'checking') return state;
      return { ...state, phase: 'error', error: 'check', version: null };
    case 'download-start':
      if (!(state.phase === 'available' || (state.phase === 'error' && state.error === 'download')) || !state.version) return state;
      return { ...state, phase: 'downloading', downloaded: 0, total: null, error: null, dismissed: false };
    case 'download-progress':
      if (state.phase !== 'downloading') return state;
      return { ...state, downloaded: Math.max(0, action.downloaded), total: action.total ?? state.total };
    case 'download-done':
      if (state.phase !== 'downloading') return state;
      return { ...state, phase: 'ready', downloaded: state.total ?? state.downloaded, error: null };
    case 'download-error':
      if (state.phase !== 'downloading') return state;
      return { ...state, phase: 'error', error: 'download' };
    case 'dismiss':
      return { ...state, dismissed: true };
    default:
      return state;
  }
}

/** 下载进度百分比（整数 0–100）；总大小未知时返回 null（界面显示不确定进度） */
export function updateProgressPercent(downloaded: number, total: number | null): number | null {
  if (total === null || total <= 0) return null;
  return Math.max(0, Math.min(100, Math.floor((downloaded / total) * 100)));
}