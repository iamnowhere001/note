import { afterEach, describe, expect, it, vi } from 'vitest';
import { ImageNetworkBlockedError, loadAttachmentUrl } from './attachments.ts';

function stubPrefs(autoImages: 'off' | null): void {
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => (autoImages === 'off' && key === 'note.network.autoImages' ? 'off' : null),
    setItem: () => undefined,
    removeItem: () => undefined,
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('附件加载的「自动加载网络图片」门控', () => {
  it('关闭开关且本机与缓存都没有时：不发起网络请求，抛出 ImageNetworkBlockedError 供界面显示占位', async () => {
    stubPrefs('off');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(loadAttachmentUrl('att-gate-off-1', 'thumb')).rejects.toBeInstanceOf(ImageNetworkBlockedError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('关闭开关但用户点击占位单独加载（allowNetwork）：仍会请求自己的服务器', async () => {
    stubPrefs('off');
    const fetchMock = vi.fn().mockResolvedValue({ status: 404, json: async () => null });
    vi.stubGlobal('fetch', fetchMock);
    await expect(loadAttachmentUrl('att-gate-off-2', 'thumb', { allowNetwork: true })).rejects.toThrow('附件下载失败');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('开关开启（默认）时保持原有自动下载行为', async () => {
    stubPrefs(null);
    const fetchMock = vi.fn().mockResolvedValue({ status: 404, json: async () => null });
    vi.stubGlobal('fetch', fetchMock);
    await expect(loadAttachmentUrl('att-gate-on-1', 'thumb')).rejects.toThrow('附件下载失败');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});