import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  capabilitiesFor,
  detectRuntime,
  isAndroidShell,
  isDesktopShell,
  hasLocalIpc,
  resetRuntimeCache,
  runtimeCapabilities,
  runtimePlatform,
} from './runtime.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  resetRuntimeCache();
});

describe('运行时能力层（M185-03）', () => {
  it('detectRuntime 按 Tauri 与平台串区分 web / macOS / Windows / Android / 其他桌面', () => {
    expect(detectRuntime(false, 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe('web');
    expect(detectRuntime(true, 'MacIntel')).toBe('macos');
    expect(detectRuntime(true, 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe('macos');
    expect(detectRuntime(true, 'Win32')).toBe('windows');
    expect(detectRuntime(true, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('windows');
    expect(
      detectRuntime(
        true,
        'Linux armv81 Mozilla/5.0 (Linux; Android 16; 23116PN5BC Build/BP2A) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36',
      ),
    ).toBe('android');
    expect(detectRuntime(true, 'Linux x86_64')).toBe('other');
  });

  it('能力表：Android 只有本地 IPC / 手机壳 / MediaStore，桌面壳才有托盘、更新、小窗与听写', () => {
    expect(capabilitiesFor('web')).toMatchObject({
      localIpc: false,
      desktopShell: false,
      androidShell: false,
      tray: false,
      updater: false,
      captureWindow: false,
      dictation: false,
      mediaStoreBackup: false,
    });
    expect(capabilitiesFor('android')).toEqual({
      localIpc: true,
      desktopShell: false,
      androidShell: true,
      tray: false,
      updater: false,
      captureWindow: false,
      dictation: false,
      mediaStoreBackup: true,
    });
    expect(capabilitiesFor('macos')).toMatchObject({
      localIpc: true,
      desktopShell: true,
      androidShell: false,
      tray: true,
      updater: true,
      captureWindow: true,
      dictation: true,
      mediaStoreBackup: false,
    });
    expect(capabilitiesFor('windows')).toMatchObject({ desktopShell: true, dictation: false, updater: true });
    expect(capabilitiesFor('other')).toMatchObject({ desktopShell: true, androidShell: false });
  });

  it('runtimePlatform 优先读 markRuntime 写入的 html[data-platform]', () => {
    vi.stubGlobal('document', { documentElement: { dataset: { platform: 'android' } } });
    expect(runtimePlatform()).toBe('android');
    expect(isAndroidShell()).toBe(true);
    expect(isDesktopShell()).toBe(false);
    expect(hasLocalIpc()).toBe(true);
    expect(runtimeCapabilities().mediaStoreBackup).toBe(true);

    vi.stubGlobal('document', { documentElement: { dataset: { platform: 'macos' } } });
    expect(runtimePlatform()).toBe('macos');
    expect(isDesktopShell()).toBe(true);
    expect(runtimeCapabilities().dictation).toBe(true);
  });

  it('无 data-platform 时按 Tauri 桥 + UA 探测：Android WebView 识别为 android，普通浏览器为 web', () => {
    vi.stubGlobal('document', { documentElement: { dataset: {} } });
    vi.stubGlobal('window', { __TAURI_INTERNALS__: { invoke: () => Promise.resolve(null) } });
    vi.stubGlobal('navigator', {
      platform: 'Linux armv81',
      userAgent: 'Mozilla/5.0 (Linux; Android 16; 23116PN5BC) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36',
    });
    resetRuntimeCache();
    expect(runtimePlatform()).toBe('android');

    vi.stubGlobal('window', {});
    vi.stubGlobal('navigator', { platform: 'MacIntel', userAgent: 'Mozilla/5.0 (Macintosh)' });
    resetRuntimeCache();
    expect(runtimePlatform()).toBe('web');
  });
});
