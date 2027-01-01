/** Android 状态栏 / 导航栏图标亮暗跟随主题（M185-04）：仅 Android 壳调 `set_system_bars` 并监听系统深浅切换 */
import { runtimeCapabilities } from './runtime.ts';
import { tauriInvoke } from './tauri.ts';

export type ResolvedTheme = 'light' | 'dark';

/** 纯函数：按 html[data-theme] 与系统深色偏好解析当前实际主题 */
export function resolveTheme(dataTheme: string | undefined, prefersDark: boolean): ResolvedTheme {
  if (dataTheme === 'dark') return 'dark';
  if (dataTheme === 'light') return 'light';
  return prefersDark ? 'dark' : 'light';
}

function currentResolvedTheme(): ResolvedTheme {
  if (typeof document === 'undefined') return 'light';
  const prefersDark =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false;
  return resolveTheme(document.documentElement.dataset.theme, prefersDark);
}

/** 把当前主题通知原生系统栏；非 Android 壳或失败时安静忽略 */
export function syncSystemBars(): void {
  if (!runtimeCapabilities().androidShell) return;
  void tauriInvoke('set_system_bars', { theme: currentResolvedTheme() }).catch(() => undefined);
}

/** 启动时挂载：同步一次并监听系统深浅切换；返回清理函数 */
export function watchSystemBars(): () => void {
  if (!runtimeCapabilities().androidShell) return () => undefined;
  syncSystemBars();
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => undefined;
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const onChange = () => syncSystemBars();
  media.addEventListener?.('change', onChange);
  return () => media.removeEventListener?.('change', onChange);
}
