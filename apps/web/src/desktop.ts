/** 桌面端运行环境标记与生产态细节（macOS 标题栏留白、快捷小窗、右键菜单与图片拖拽守卫）。 */
import { isTauri } from './tauri.ts';

/** 在首次渲染前写入 html 数据集：`data-platform="macos"` 供 Overlay 标题栏样式使用，`data-window="capture"` 标记小窗。 */
export function markRuntime(): void {
  const html = document.documentElement;
  if (new URLSearchParams(location.search).get('window') === 'capture') html.dataset.window = 'capture';
  if (!isTauri()) return;
  const isMac = /Mac/i.test(navigator.platform || navigator.userAgent);
  html.dataset.platform = isMac ? 'macos' : 'other';
}

export function isMacDesktop(): boolean {
  return document.documentElement.dataset.platform === 'macos';
}

/**
 * 桌面端细节守卫：
 * - 右键菜单：输入类控件保留系统编辑菜单（剪切/复制/粘贴），其余区域不弹 WebKit 的「重新载入/检查元素」；
 * - 图片不可拖拽（避免拖出幽灵图）。
 * 右键拦截仅在构建产物（生产态）生效，开发态保留调试入口。
 */
export function guardDesktopInput(): void {
  if (!isTauri()) return;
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