import { afterEach, describe, expect, it, vi } from 'vitest';
import { deviceName, deviceNameOf, devicePlatformOf } from './http.ts';
import { resetRuntimeCache } from '../app/runtime.ts';

describe('设备上报名称与平台（M185-03）', () => {
  const ANDROID_UA =
    'Mozilla/5.0 (Linux; Android 16; 23116PN5BC) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36';

  it('Android 壳上报「Android 手机」与 platform=android；浏览器保持 Android 浏览器 / web', () => {
    expect(deviceNameOf('android', ANDROID_UA)).toBe('Android 手机');
    expect(devicePlatformOf('android')).toBe('android');
    expect(deviceNameOf('web', ANDROID_UA)).toBe('Android 浏览器');
    expect(devicePlatformOf('web')).toBe('web');
  });

  it('deviceName() 在 Android 壳（html[data-platform=android]）下返回「Android 手机」', () => {
    vi.stubGlobal('document', { documentElement: { dataset: { platform: 'android' } } });
    vi.stubGlobal('navigator', { platform: 'Linux armv81', userAgent: ANDROID_UA });
    resetRuntimeCache();
    expect(deviceName()).toBe('Android 手机');
    vi.unstubAllGlobals();
    resetRuntimeCache();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetRuntimeCache();
  });

  it('桌面壳保持原设备名与 desktop 平台', () => {
    expect(deviceNameOf('macos', 'Mozilla/5.0 (Macintosh)')).toBe('Mac 桌面端');
    expect(deviceNameOf('windows', 'Mozilla/5.0 (Windows NT 10.0)')).toBe('Windows 桌面端');
    expect(deviceNameOf('other', 'Linux x86_64')).toBe('桌面端');
    expect(devicePlatformOf('macos')).toBe('desktop');
    expect(devicePlatformOf('windows')).toBe('desktop');
    expect(devicePlatformOf('other')).toBe('desktop');
  });
});
