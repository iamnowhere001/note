import { describe, expect, it } from 'vitest';
import {
  CAPTURE_SHORTCUT_KEY,
  CAPTURE_SHORTCUT_PRESETS,
  DEFAULT_CAPTURE_SHORTCUT,
  captureShortcutLabel,
  modifierKeyLabel,
  normalizeCaptureShortcut,
  readCaptureShortcut,
  writeCaptureShortcut,
} from './shortcutPrefs.ts';

function memoryStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe('桌面全局快捷键偏好', () => {
  it('未设置或损坏的值回落到默认 ⌘⇧Space', () => {
    expect(readCaptureShortcut(memoryStorage())).toBe(DEFAULT_CAPTURE_SHORTCUT);
    expect(readCaptureShortcut(memoryStorage({ [CAPTURE_SHORTCUT_KEY]: 'not-a-shortcut' }))).toBe(DEFAULT_CAPTURE_SHORTCUT);
    expect(normalizeCaptureShortcut(null)).toBe(DEFAULT_CAPTURE_SHORTCUT);
    expect(normalizeCaptureShortcut(123)).toBe(DEFAULT_CAPTURE_SHORTCUT);
  });

  it('写入预设后可读回，非预设值再次归一化为默认', () => {
    const storage = memoryStorage();
    const alt = CAPTURE_SHORTCUT_PRESETS[1]!;
    writeCaptureShortcut(alt.accelerator, storage);
    expect(readCaptureShortcut(storage)).toBe(alt.accelerator);
    writeCaptureShortcut('Super+Z', storage);
    expect(readCaptureShortcut(storage)).toBe(DEFAULT_CAPTURE_SHORTCUT);
  });

  it('预设的显示键帽与标签文案', () => {
    expect(captureShortcutLabel(DEFAULT_CAPTURE_SHORTCUT)).toBe('⌘ ⇧ Space');
    expect(captureShortcutLabel(CAPTURE_SHORTCUT_PRESETS[2]!.accelerator)).toBe('⌃ ⇧ Space');
    expect(captureShortcutLabel('unknown')).toBe('⌘ ⇧ Space');
  });

  it('主修饰键按平台显示：macOS / iOS 用 ⌘，Windows / Linux 用 Ctrl', () => {
    expect(modifierKeyLabel('MacIntel')).toBe('⌘');
    expect(modifierKeyLabel('iPhone')).toBe('⌘');
    expect(modifierKeyLabel('iPad')).toBe('⌘');
    expect(modifierKeyLabel('Win32')).toBe('Ctrl');
    expect(modifierKeyLabel('Linux x86_64')).toBe('Ctrl');
    expect(modifierKeyLabel('')).toBe('Ctrl');
  });
});
