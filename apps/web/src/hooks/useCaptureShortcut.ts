/** 启动时把本机保存的全局快捷键偏好同步给 Rust 壳（仅桌面端；失败保持默认 ⌘⇧Space） */
import { useEffect } from 'react';
import { tauriInvoke } from '../app/tauri.ts';
import { runtimeCapabilities } from '../app/runtime.ts';
import { readCaptureShortcut } from '../domain/prefs/shortcutPrefs.ts';

/** 把全局快捷键偏好同步给桌面壳；Android / Web 直接返回，不发 IPC */
export function syncCaptureShortcut(): void {
  if (!runtimeCapabilities().desktopShell) return;
  void tauriInvoke('set_capture_shortcut', { accelerator: readCaptureShortcut() }).catch(() => undefined);
}

export function useCaptureShortcutSync(): void {
  useEffect(() => syncCaptureShortcut(), []);
}
