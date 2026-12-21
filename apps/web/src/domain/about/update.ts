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

/**
 * 阶段：idle → checking → latest | available → downloading → installing → ready
 * 任一检查/下载/安装失败进入 error（带 stage + code），可按环节重试。
 */
export type DesktopUpdatePhase =
  | 'idle'
  | 'checking'
  | 'latest'
  | 'available'
  | 'downloading'
  | 'installing'
  | 'ready'
  | 'error';

/** 出错环节：check = 检查清单；download = 下载/校验/安装任一环节 */
export type UpdateErrorStage = 'check' | 'download';

/** 失败分类（与 Rust `UpdateErrorCode` 的 camelCase 序列化一一对应；未知值收敛为 unknown） */
export type UpdateErrorCode =
  | 'network'
  | 'unsupported'
  | 'signature'
  | 'permission'
  | 'disk'
  | 'busy'
  | 'install'
  | 'unknown';

const UPDATE_ERROR_CODES: readonly UpdateErrorCode[] = [
  'network',
  'unsupported',
  'signature',
  'permission',
  'disk',
  'busy',
  'install',
  'unknown',
];

/** 把后端错误对象/异常里的错误码收敛到已知枚举，不把英文原文展示给用户 */
export function toUpdateErrorCode(raw: unknown): UpdateErrorCode {
  const code =
    typeof raw === 'object' && raw !== null && 'code' in raw ? (raw as { code?: unknown }).code : raw;
  return typeof code === 'string' && (UPDATE_ERROR_CODES as readonly string[]).includes(code)
    ? (code as UpdateErrorCode)
    : 'unknown';
}

export interface DesktopUpdateInfo {
  currentVersion: string;
  version: string;
  notes?: string | null;
  /** 发布时间（Unix 秒） */
  publishedAt?: number | null;
}

/** 重启前写入、启动后消费的一次性「已更新」确认 */
export interface InstalledNotice {
  version: string;
  from: string | null;
  notes: string | null;
}

export interface DesktopUpdateError {
  stage: UpdateErrorStage;
  code: UpdateErrorCode;
}

export interface DesktopUpdateState {
  phase: DesktopUpdatePhase;
  /** 发现的（或正在下载/待重启的）新版本号；重新检查失败时保留，避免丢失已可下载的版本 */
  version: string | null;
  notes: string | null;
  /** 新版本发布时间（Unix 秒） */
  publishedAt: number | null;
  downloaded: number;
  total: number | null;
  /** 指数平滑后的下载速度（字节/秒）；仅下载阶段有值 */
  speedBps: number | null;
  /** 最近一次进度采样（或开始下载）的时间（ms），用于计算速度 */
  progressAt: number | null;
  error: DesktopUpdateError | null;
  /** 用户收起了横幅（下载中即「后台下载」）：下载完成/失败/重新发现新版本时复位 */
  dismissed: boolean;
  /** 已请求取消，等待后端确认（避免取消与完成竞态时误判状态） */
  cancelling: boolean;
  /** 最近一次检查完成的时间（ms）；失败也记录，用于前台/定时复查的节流 */
  checkedAt: number | null;
  /** 重启到新版本后的一次性确认；点「知道了」清空 */
  installed: InstalledNotice | null;
}

export type DesktopUpdateAction =
  | { type: 'check-start' }
  | { type: 'check-none'; at: number }
  | { type: 'check-found'; info: DesktopUpdateInfo; at: number }
  | { type: 'check-error'; code?: UpdateErrorCode; at: number }
  | { type: 'download-start'; at: number }
  | { type: 'download-progress'; downloaded: number; total: number | null; at: number }
  | { type: 'install-start' }
  | { type: 'download-done'; version?: string }
  | { type: 'download-cancelled' }
  | { type: 'download-up-to-date'; at: number }
  | { type: 'download-error'; code: UpdateErrorCode }
  | { type: 'cancel-request' }
  | { type: 'cancel-reset' }
  | { type: 'dismiss' }
  | { type: 'installed-detected'; notice: InstalledNotice }
  | { type: 'installed-dismiss' };

export function initialUpdateState(): DesktopUpdateState {
  return {
    phase: 'idle',
    version: null,
    notes: null,
    publishedAt: null,
    downloaded: 0,
    total: null,
    speedBps: null,
    progressAt: null,
    error: null,
    dismissed: false,
    cancelling: false,
    checkedAt: null,
    installed: null,
  };
}

/** 速度指数平滑系数：新采样占 35%，抑制单次抖动导致剩余时间跳变 */
const SPEED_SMOOTHING = 0.35;

export function updateReducer(state: DesktopUpdateState, action: DesktopUpdateAction): DesktopUpdateState {
  switch (action.type) {
    case 'check-start':
      // 检查/下载/安装/已就绪期间不允许被重新检查覆盖；已是 available 时保留版本信息，重新检查失败还能回退下载
      if (
        state.phase === 'checking' ||
        state.phase === 'downloading' ||
        state.phase === 'installing' ||
        state.phase === 'ready'
      ) {
        return state;
      }
      return {
        ...state,
        phase: 'checking',
        downloaded: 0,
        total: null,
        speedBps: null,
        progressAt: null,
        error: null,
        cancelling: false,
      };
    case 'check-none':
      if (state.phase !== 'checking') return state;
      return {
        ...state,
        phase: 'latest',
        version: null,
        notes: null,
        publishedAt: null,
        error: null,
        checkedAt: action.at,
      };
    case 'check-found':
      if (state.phase !== 'checking') return state;
      return {
        ...state,
        phase: 'available',
        version: action.info.version,
        notes: action.info.notes ?? null,
        publishedAt: action.info.publishedAt ?? null,
        downloaded: 0,
        total: null,
        speedBps: null,
        progressAt: null,
        error: null,
        dismissed: false,
        cancelling: false,
        checkedAt: action.at,
        // 又发现了更新的版本：上一次「已更新到」的一次性确认已过时
        installed: null,
      };
    case 'check-error':
      if (state.phase !== 'checking') return state;
      // 已发现新版本后手动复查失败：回到 available，保留可下载的版本信息
      if (state.version) {
        return { ...state, phase: 'available', error: null, checkedAt: action.at };
      }
      return {
        ...state,
        phase: 'error',
        error: { stage: 'check', code: action.code ?? 'unknown' },
        checkedAt: action.at,
      };
    case 'download-start':
      if (
        !(state.phase === 'available' || (state.phase === 'error' && state.error?.stage === 'download')) ||
        !state.version
      ) {
        return state;
      }
      return {
        ...state,
        phase: 'downloading',
        downloaded: 0,
        total: null,
        speedBps: null,
        progressAt: action.at,
        error: null,
        dismissed: false,
        cancelling: false,
      };
    case 'download-progress': {
      if (state.phase !== 'downloading') return state;
      const downloaded = Math.max(state.downloaded, Math.max(0, action.downloaded));
      const total = action.total ?? state.total;
      let speedBps = state.speedBps;
      if (state.progressAt !== null && action.at > state.progressAt) {
        const elapsed = (action.at - state.progressAt) / 1000;
        const instant = Math.max(0, (downloaded - state.downloaded) / elapsed);
        speedBps = state.speedBps === null ? instant : state.speedBps * (1 - SPEED_SMOOTHING) + instant * SPEED_SMOOTHING;
      }
      return { ...state, downloaded, total, speedBps: speedBps === null ? null : Math.max(0, speedBps), progressAt: action.at };
    }
    case 'install-start':
      if (state.phase !== 'downloading') return state;
      return { ...state, phase: 'installing', speedBps: null, progressAt: null };
    case 'download-done':
      // 安装完成后直接返回（没收到 installing 事件）也兼容
      if (state.phase !== 'downloading' && state.phase !== 'installing') return state;
      return {
        ...state,
        phase: 'ready',
        // 重试下载时后端会重新检查清单，可能装上了比界面缓存更新的版本
        version: action.version && action.version.length > 0 ? action.version : state.version,
        downloaded: state.total ?? state.downloaded,
        speedBps: null,
        progressAt: null,
        error: null,
        dismissed: false,
        cancelling: false,
      };
    case 'download-cancelled':
      if (state.phase !== 'downloading' && state.phase !== 'installing') return state;
      return {
        ...state,
        phase: 'available',
        downloaded: 0,
        total: null,
        speedBps: null,
        progressAt: null,
        error: null,
        cancelling: false,
      };
    case 'download-up-to-date':
      // 下载前发现远端已无新版本（如 Release 被撤回）：回到最新，而不是误报「已就绪」
      if (state.phase !== 'downloading' && state.phase !== 'installing') return state;
      return {
        ...state,
        phase: 'latest',
        version: null,
        notes: null,
        publishedAt: null,
        downloaded: 0,
        total: null,
        speedBps: null,
        progressAt: null,
        error: null,
        cancelling: false,
        checkedAt: action.at,
      };
    case 'download-error':
      if (state.phase !== 'downloading' && state.phase !== 'installing') return state;
      return {
        ...state,
        phase: 'error',
        error: { stage: 'download', code: action.code },
        speedBps: null,
        progressAt: null,
        dismissed: false,
        cancelling: false,
      };
    case 'cancel-request':
      if (state.phase !== 'downloading' || state.cancelling) return state;
      return { ...state, cancelling: true };
    case 'cancel-reset':
      if (state.phase !== 'downloading') return state;
      return { ...state, cancelling: false };
    case 'dismiss':
      return { ...state, dismissed: true };
    case 'installed-detected':
      return { ...state, installed: action.notice };
    case 'installed-dismiss':
      return { ...state, installed: null };
    default:
      return state;
  }
}

/** 下载进度百分比（整数 0–100）；总大小未知时返回 null（界面显示不确定进度） */
export function updateProgressPercent(downloaded: number, total: number | null): number | null {
  if (total === null || total <= 0) return null;
  return Math.max(0, Math.min(100, Math.floor((downloaded / total) * 100)));
}

/** 预计剩余下载秒数：总大小或速度未知、或预计超过 1 小时时返回 null（不给出误导性的估算） */
export function updateEtaSeconds(downloaded: number, total: number | null, speedBps: number | null): number | null {
  if (total === null || total <= 0 || speedBps === null || speedBps <= 0) return null;
  const remaining = total - Math.max(0, downloaded);
  if (remaining <= 0) return 0;
  const eta = Math.ceil(remaining / speedBps);
  return Number.isFinite(eta) && eta <= 3600 ? eta : null;
}