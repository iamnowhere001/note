import { describe, expect, it } from 'vitest';
import { CLIENT_DOWNLOAD_URL, PLATFORM_COPY, desktopSettingsEnabled, isWebPlatform } from './platformCopy.ts';

describe('设置平台区分文案', () => {
  it('只有网页版展示安装到主屏引导', () => {
    expect(isWebPlatform('web')).toBe(true);
    expect(isWebPlatform('macos')).toBe(false);
    expect(isWebPlatform('desktop')).toBe(false);
  });

  it('Android 壳虽复用桌面本地库，但不启用桌面设置（快捷键组 / 桌面更新文案）', () => {
    expect(desktopSettingsEnabled(true, 'android')).toBe(false);
    expect(desktopSettingsEnabled(true, 'macos')).toBe(true);
    expect(desktopSettingsEnabled(true, 'desktop')).toBe(true);
    expect(desktopSettingsEnabled(false, 'web')).toBe(false);
  });

  it('客户端下载入口指向 GitHub Releases 最新版本页', () => {
    expect(CLIENT_DOWNLOAD_URL).toBe('https://github.com/iamnowhere001/note/releases/latest');
    expect(PLATFORM_COPY.aboutClientTitle).toBe('下载桌面客户端');
    expect(PLATFORM_COPY.aboutClientDesc).toContain('macOS');
    expect(PLATFORM_COPY.aboutClientDesc).toContain('Windows');
    expect(PLATFORM_COPY.aboutClientDesc).toContain('SmartScreen');
    expect(PLATFORM_COPY.aboutClientAction).toBe('前往下载');
    expect(PLATFORM_COPY.scWebGlobalHint).toContain('桌面客户端');
  });
});
