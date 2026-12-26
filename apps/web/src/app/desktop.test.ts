import { describe, expect, it } from 'vitest';
import { detectDesktopPlatform, isMacDesktop, isWindowsDesktop, revealActionLabel } from './desktop.ts';
import { COPY } from '../design/copy.ts';

describe('桌面端平台判定（M103-02）', () => {
  it('按 navigator 平台字符串区分 macOS / Windows / 其他', () => {
    expect(detectDesktopPlatform('MacIntel')).toBe('macos');
    expect(detectDesktopPlatform('Win32')).toBe('windows');
    expect(detectDesktopPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('windows');
    expect(detectDesktopPlatform('Linux x86_64')).toBe('other');
  });

  it('非浏览器环境安全返回 false；导出定位动作在非 macOS 使用资源管理器文案', () => {
    expect(isMacDesktop()).toBe(false);
    expect(isWindowsDesktop()).toBe(false);
    expect(revealActionLabel()).toBe(COPY.revealInExplorer);
    expect(COPY.revealInExplorer).toContain('资源管理器');
    expect(COPY.captureHintWin).toContain('Ctrl+Enter');
  });
});
