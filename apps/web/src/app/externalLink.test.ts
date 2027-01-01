import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isAllowedExternalUrl, openExternalUrl } from './externalLink.ts';
import { resetRuntimeCache } from './runtime.ts';

const invoke = vi.fn();
const open = vi.fn();

function stubPlatform(platform: string): void {
  vi.stubGlobal('document', { documentElement: { dataset: platform ? { platform } : {} } });
  vi.stubGlobal('window', { open, __TAURI_INTERNALS__: { invoke } });
}

beforeEach(() => {
  invoke.mockReset();
  invoke.mockResolvedValue(null);
  open.mockReset();
  resetRuntimeCache();
});
afterEach(() => {
  vi.unstubAllGlobals();
  resetRuntimeCache();
});

describe('打开外链（M185-05）', () => {
  it('白名单只放行 https://：拒绝 http / javascript / intent / 空白 / 控制字符', () => {
    expect(isAllowedExternalUrl('https://github.com/iamnowhere001/note/releases/latest')).toBe(true);
    expect(isAllowedExternalUrl('http://github.com/iamnowhere001/note')).toBe(false);
    expect(isAllowedExternalUrl('javascript:alert(1)')).toBe(false);
    expect(isAllowedExternalUrl('intent://scan/#Intent;scheme=zxing;end')).toBe(false);
    expect(isAllowedExternalUrl('https://')).toBe(false);
    expect(isAllowedExternalUrl('https://example.com/a b')).toBe(false);
    expect(isAllowedExternalUrl('https://example.com/\n')).toBe(false);
    expect(isAllowedExternalUrl('https://example.com/\u0007')).toBe(false);
  });

  it('Android 壳经 open_url 命令打开；非 Android 壳走 window.open；非法链接谁也不打开', () => {
    stubPlatform('android');
    openExternalUrl('https://github.com/iamnowhere001/note/releases/tag/v0.2.4');
    expect(invoke).toHaveBeenCalledWith('open_url', {
      url: 'https://github.com/iamnowhere001/note/releases/tag/v0.2.4',
    });
    expect(open).not.toHaveBeenCalled();

    invoke.mockClear();
    openExternalUrl('http://example.com');
    expect(invoke).not.toHaveBeenCalled();

    stubPlatform('');
    openExternalUrl('https://example.com');
    expect(open).toHaveBeenCalledWith('https://example.com', '_blank', 'noreferrer');
    expect(invoke).not.toHaveBeenCalled();
  });
});
