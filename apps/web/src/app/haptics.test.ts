import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { haptic } from './haptics.ts';
import { resolveTheme, syncSystemBars, watchSystemBars } from './systemBars.ts';
import { resetRuntimeCache } from './runtime.ts';
import { writeHapticsEnabled } from '../domain/prefs/androidPrefs.ts';
import { resetDesktopUpdate } from '../hooks/useDesktopUpdate.ts';

const invoke = vi.fn();

function stubPlatform(platform: string): void {
  vi.stubGlobal('document', {
    documentElement: { dataset: { platform }, style: { setProperty: vi.fn(), removeProperty: vi.fn() } },
  });
  vi.stubGlobal('window', {
    __TAURI_INTERNALS__: { invoke },
    matchMedia: () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }),
  });
}

beforeEach(() => {
  invoke.mockReset();
  invoke.mockResolvedValue(null);
  resetRuntimeCache();
});
afterEach(() => {
  vi.unstubAllGlobals();
  resetRuntimeCache();
  resetDesktopUpdate();
});

describe('Android 触感与系统栏（M185-04）', () => {
  it('Android 壳默认触感开启 → impact 调 haptic 命令；设置关闭后不再发 IPC；桌面/网页不触发', () => {
    const kv = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => kv.get(key) ?? null,
      setItem: (key: string, value: string) => void kv.set(key, value),
    });
    stubPlatform('android');
    haptic('impact');
    expect(invoke).toHaveBeenCalledWith('haptic', { kind: 'impact' });
    invoke.mockClear();
    writeHapticsEnabled(false);
    haptic('impact');
    expect(invoke).not.toHaveBeenCalled();
    writeHapticsEnabled(true);
    vi.stubGlobal('document', { documentElement: { dataset: { platform: 'macos' } } });
    haptic('selection');
    expect(invoke).not.toHaveBeenCalled();
  });

  it('resolveTheme 按 html[data-theme] 与系统深色偏好解析；syncSystemBars 只在 Android 壳发 set_system_bars', () => {
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme(undefined, true)).toBe('dark');
    expect(resolveTheme(undefined, false)).toBe('light');

    stubPlatform('android');
    syncSystemBars();
    expect(invoke).toHaveBeenCalledWith('set_system_bars', { theme: 'light' });
    invoke.mockClear();
    const stop = watchSystemBars();
    expect(invoke).toHaveBeenCalledWith('set_system_bars', { theme: 'light' });
    stop();
    invoke.mockClear();
    vi.stubGlobal('document', { documentElement: { dataset: { platform: 'web' } } });
    syncSystemBars();
    expect(invoke).not.toHaveBeenCalled();
  });
});
