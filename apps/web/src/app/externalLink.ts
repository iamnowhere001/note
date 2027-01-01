/** 打开外链（M185-05）：Android 壳经 Rust `open_url` 拉起系统浏览器（只放行 https://）；其余平台走 window.open */
import { runtimeCapabilities } from './runtime.ts';
import { tauriInvoke } from './tauri.ts';

/** 纯函数：外链白名单——只允许 https:// 且有主机名、无空白与控制字符 */
export function isAllowedExternalUrl(url: string): boolean {
  if (typeof url !== 'string') return false;
  if (!/^https:\/\/[^\s]+$/.test(url)) return false;
  return !/[\u0000-\u001f\u007f]/.test(url);
}

export function openExternalUrl(url: string): void {
  if (!isAllowedExternalUrl(url)) return;
  if (runtimeCapabilities().androidShell) {
    void tauriInvoke('open_url', { url }).catch(() => undefined);
    return;
  }
  if (typeof window !== 'undefined' && typeof window.open === 'function') {
    window.open(url, '_blank', 'noreferrer');
  }
}
