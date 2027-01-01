/**
 * 运行时能力层（ADR-0067 / M185-03）：把原来混着「有本地 IPC」和「是桌面壳」两义的 `isTauri()`
 * 拆成平台 + 能力表。桌面专属命令（更新、托盘、快捷记录、听写、reveal）只认 `desktopShell`；
 * Android 壳只认 `localIpc` / `androidShell` / `mediaStoreBackup`，不会误触桌面命令。
 */

export type RuntimePlatform = 'web' | 'macos' | 'windows' | 'other' | 'android';

export interface RuntimeCapabilities {
  /** 有 Tauri IPC（macOS / Windows / 其他桌面壳与 Android 壳） */
  localIpc: boolean;
  /** 桌面壳（macOS / Windows / 其他桌面） */
  desktopShell: boolean;
  /** Android 壳 */
  androidShell: boolean;
  /** 菜单栏 / 托盘 */
  tray: boolean;
  /** 应用内更新检查（桌面壳） */
  updater: boolean;
  /** 快捷记录小窗与全局快捷键 */
  captureWindow: boolean;
  /** macOS 系统听写 */
  dictation: boolean;
  /** 导出备份写 MediaStore（Android） */
  mediaStoreBackup: boolean;
}

const WEB_CAPS: RuntimeCapabilities = {
  localIpc: false,
  desktopShell: false,
  androidShell: false,
  tray: false,
  updater: false,
  captureWindow: false,
  dictation: false,
  mediaStoreBackup: false,
};

const DESKTOP_CAPS: RuntimeCapabilities = {
  localIpc: true,
  desktopShell: true,
  androidShell: false,
  tray: true,
  updater: true,
  captureWindow: true,
  dictation: false,
  mediaStoreBackup: false,
};

const MAC_CAPS: RuntimeCapabilities = { ...DESKTOP_CAPS, dictation: true };

const ANDROID_CAPS: RuntimeCapabilities = {
  localIpc: true,
  desktopShell: false,
  androidShell: true,
  tray: false,
  updater: false,
  captureWindow: false,
  dictation: false,
  mediaStoreBackup: true,
};

const CAPABILITIES: Record<RuntimePlatform, RuntimeCapabilities> = {
  web: WEB_CAPS,
  macos: MAC_CAPS,
  windows: DESKTOP_CAPS,
  other: DESKTOP_CAPS,
  android: ANDROID_CAPS,
};

/** 纯函数：按「是否有 Tauri IPC + 平台串（navigator.platform / userAgent 合并）」判定运行平台 */
export function detectRuntime(hasTauri: boolean, ua: string): RuntimePlatform {
  if (!hasTauri) return 'web';
  if (/Android/i.test(ua)) return 'android';
  if (/Mac/i.test(ua)) return 'macos';
  if (/Win/i.test(ua)) return 'windows';
  return 'other';
}

/** 纯函数：平台 → 能力表 */
export function capabilitiesFor(platform: RuntimePlatform): RuntimeCapabilities {
  return CAPABILITIES[platform];
}

let cachedPlatform: RuntimePlatform | null = null;

/** 当前运行平台（首帧前 markRuntime 已写入 html[data-platform]；首次调用按环境探测并缓存） */
export function runtimePlatform(): RuntimePlatform {
  // markRuntime 写入的 html[data-platform] 是运行时判定的唯一权威（测试与诊断可替换）
  const marked = typeof document === 'undefined' ? undefined : document.documentElement?.dataset?.platform;
  if (marked === 'macos' || marked === 'windows' || marked === 'other' || marked === 'android') return marked;
  if (cachedPlatform !== null) return cachedPlatform;
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'web';
  const hasTauri = typeof window.__TAURI_INTERNALS__?.invoke === 'function';
  const raw = `${navigator.platform ?? ''} ${navigator.userAgent ?? ''}`;
  cachedPlatform = detectRuntime(hasTauri, raw);
  return cachedPlatform;
}

/** 当前平台能力表 */
export function runtimeCapabilities(platform: RuntimePlatform = runtimePlatform()): RuntimeCapabilities {
  return capabilitiesFor(platform);
}

/** 有本地 IPC（Tauri 桌面或 Android 壳） */
export function hasLocalIpc(): boolean {
  return runtimeCapabilities().localIpc;
}

/** 桌面壳（macOS / Windows / 其他桌面） */
export function isDesktopShell(): boolean {
  return runtimeCapabilities().desktopShell;
}

/** Android 壳 */
export function isAndroidShell(): boolean {
  return runtimeCapabilities().androidShell;
}

/** 仅供单测：重置平台缓存（真实运行时平台在启动后不变） */
export function resetRuntimeCache(): void {
  cachedPlatform = null;
}
