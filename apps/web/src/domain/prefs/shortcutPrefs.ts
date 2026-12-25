/** 桌面全局快捷键偏好（设备本地 localStorage）：预设列表 + 安全归一化，默认 ⌘⇧Space。 */
interface PrefsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface CaptureShortcutPreset {
  accelerator: string;
  chords: string[];
}

export const CAPTURE_SHORTCUT_PRESETS: readonly CaptureShortcutPreset[] = [
  { accelerator: 'CommandOrControl+Shift+Space', chords: ['⌘', '⇧', 'Space'] },
  { accelerator: 'CommandOrControl+Alt+Space', chords: ['⌘', '⌥', 'Space'] },
  { accelerator: 'Control+Shift+Space', chords: ['⌃', '⇧', 'Space'] },
  { accelerator: 'Alt+Shift+Space', chords: ['⌥', '⇧', 'Space'] },
] as const;

export const DEFAULT_CAPTURE_SHORTCUT = CAPTURE_SHORTCUT_PRESETS[0]!.accelerator;
export const CAPTURE_SHORTCUT_KEY = 'note.capture.shortcut';

function defaultStorage(): PrefsStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function isCaptureShortcutPreset(value: string): boolean {
  return CAPTURE_SHORTCUT_PRESETS.some((p) => p.accelerator === value);
}

export function normalizeCaptureShortcut(value: unknown): string {
  return typeof value === 'string' && isCaptureShortcutPreset(value) ? value : DEFAULT_CAPTURE_SHORTCUT;
}

export function readCaptureShortcut(storage: PrefsStorage | null = defaultStorage()): string {
  if (!storage) return DEFAULT_CAPTURE_SHORTCUT;
  try {
    return normalizeCaptureShortcut(storage.getItem(CAPTURE_SHORTCUT_KEY));
  } catch {
    return DEFAULT_CAPTURE_SHORTCUT;
  }
}

export function writeCaptureShortcut(accelerator: string, storage: PrefsStorage | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(CAPTURE_SHORTCUT_KEY, normalizeCaptureShortcut(accelerator));
  } catch {
    // 配额不足时忽略偏好持久化
  }
}

export function captureShortcutChords(accelerator: string): string[] {
  const normalized = normalizeCaptureShortcut(accelerator);
  return (CAPTURE_SHORTCUT_PRESETS.find((p) => p.accelerator === normalized) ?? CAPTURE_SHORTCUT_PRESETS[0]!).chords;
}

export function captureShortcutLabel(accelerator: string): string {
  return captureShortcutChords(accelerator).join(' ');
}

/** 把加速键字符串拆成令牌序列：CommandOrControl / Control / Alt / Shift / 实键（未知值归一化为默认预设） */
export function acceleratorTokens(accelerator: string): string[] {
  return normalizeCaptureShortcut(accelerator).split('+');
}

/** 主修饰键显示：macOS / iOS 用 ⌘，其余平台用 Ctrl（与全局快捷键监听一致） */
export function modifierKeyLabel(platform: string): string {
  return /Mac|iPhone|iPad|iPod/i.test(platform) ? '⌘' : 'Ctrl';
}
