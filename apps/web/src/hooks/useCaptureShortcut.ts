/** 启动时把本机保存的全局快捷键偏好同步给 Rust 壳（仅桌面端；失败保持默认 ⌘⇧Space） */
import { useEffect } from 'react';
import { isTauri, tauriInvoke } from '../app/tauri.ts';
import { readCaptureShortcut } from '../domain/prefs/shortcutPrefs.ts';

export function useCaptureShortcutSync(): void {
  useEffect(() => {
    if (!isTauri()) return;
    void tauriInvoke('set_capture_shortcut', { accelerator: readCaptureShortcut() }).catch(() => undefined);
  }, []);
}
