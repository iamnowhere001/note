/** 桌面端运行环境标记与生产态细节（平台判定、macOS 标题栏留白、快捷小窗、右键菜单与图片拖拽守卫）。 */
import { COPY } from '../design/copy.ts';
import { detectRuntime, runtimeCapabilities, runtimePlatform } from './runtime.ts';

export type DesktopPlatform = 'macos' | 'windows' | 'other';

/** 纯函数：按 navigator.platform / userAgent 判定桌面平台；Windows WebView2 通常报告 Win32。 */
export function detectDesktopPlatform(raw: string): DesktopPlatform {
  const platform = detectRuntime(true, raw);
  return platform === 'macos' || platform === 'windows' ? platform : 'other';
}

/**
 * 在首次渲染前写入 html 数据集：`data-platform` 标记 macos / windows / other / android
 * （macOS Overlay 标题栏样式只认 macos，Android 手机骨架样式只认 android），`data-window="capture"` 标记小窗。
 */
export function markRuntime(): void {
  const html = document.documentElement;
  if (new URLSearchParams(location.search).get('window') === 'capture') html.dataset.window = 'capture';
  const platform = runtimePlatform();
  if (platform !== 'web') html.dataset.platform = platform;
}

export function isMacDesktop(): boolean {
  return typeof document !== 'undefined' && document.documentElement.dataset.platform === 'macos';
}

export function isWindowsDesktop(): boolean {
  return typeof document !== 'undefined' && document.documentElement.dataset.platform === 'windows';
}

/** 导出成功提示里的「打开所在位置」动作文案：macOS 访达，Windows 资源管理器。 */
export function revealActionLabel(): string {
  return isMacDesktop() ? COPY.revealInFinder : COPY.revealInExplorer;
}

/**
 * 桌面端细节守卫：
 * - 右键菜单：输入类控件保留系统编辑菜单（剪切/复制/粘贴），其余区域不弹 WebKit 的「重新载入/检查元素」；
 * - 图片不可拖拽（避免拖出幽灵图）。
 * 仅桌面壳生效（Android 触屏不挂右键守卫）；右键拦截只在构建产物（生产态）生效，开发态保留调试入口。
 */
export function guardDesktopInput(): void {
  if (!runtimeCapabilities().desktopShell) return;
  if (import.meta.env.PROD) {
    document.addEventListener('contextmenu', (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target?.closest('input, textarea, [contenteditable="true"]')) event.preventDefault();
    });
  }
  document.addEventListener('dragstart', (event) => {
    if (event.target instanceof Element && event.target.closest('img')) event.preventDefault();
  });
}
