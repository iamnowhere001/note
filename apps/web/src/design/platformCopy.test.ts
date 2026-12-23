import { describe, expect, it } from 'vitest';
import { CLIENT_DOWNLOAD_URL, PLATFORM_COPY, isWebPlatform, settingsPlatformLabel } from './platformCopy.ts';

describe('设置平台区分文案', () => {
  it('网页版与桌面端（含 macOS）显示不同平台标签', () => {
    expect(settingsPlatformLabel('web')).toBe('网页版');
    expect(settingsPlatformLabel('macos')).toBe('macOS 客户端');
    expect(settingsPlatformLabel('desktop')).toBe('桌面客户端');
    expect(new Set([settingsPlatformLabel('web'), settingsPlatformLabel('macos'), settingsPlatformLabel('desktop')]).size).toBe(3);
  });

  it('只有网页版展示下载客户端与安装引导', () => {
    expect(isWebPlatform('web')).toBe(true);
    expect(isWebPlatform('macos')).toBe(false);
    expect(isWebPlatform('desktop')).toBe(false);
  });

  it('客户端下载入口指向 GitHub Releases 最新版本页', () => {
    expect(CLIENT_DOWNLOAD_URL).toBe('https://github.com/iamnowhere001/note/releases/latest');
    expect(PLATFORM_COPY.clientDescWeb).toContain('macOS');
    expect(PLATFORM_COPY.clientDescMobile).toContain('电脑');
    expect(PLATFORM_COPY.scWebGlobalHint).toContain('桌面客户端');
  });
});
