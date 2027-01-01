import { afterEach, describe, expect, it, vi } from 'vitest';
import { LATEST_RELEASE_API, fetchLatestRelease, parseLatestRelease } from './githubRelease.ts';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('GitHub 最新 Release 解析（M185-05）', () => {
  it('解析 tag_name（去 v 前缀）、页面地址、正文与发布时间', () => {
    expect(
      parseLatestRelease({
        tag_name: 'v0.2.4',
        html_url: 'https://github.com/iamnowhere001/note/releases/tag/v0.2.4',
        body: '修复若干问题',
        published_at: '2027-01-01T00:00:00Z',
      }),
    ).toEqual({
      version: '0.2.4',
      url: 'https://github.com/iamnowhere001/note/releases/tag/v0.2.4',
      notes: '修复若干问题',
      publishedAt: '2027-01-01T00:00:00Z',
    });
    expect(parseLatestRelease({ tag_name: '0.2.5', html_url: 'https://github.com/x/y', body: null })).toMatchObject({
      version: '0.2.5',
      notes: null,
    });
  });

  it('缺字段 / 非语义化版本 / 非 https 地址 / 非对象都安全返回 null', () => {
    expect(parseLatestRelease(null)).toBeNull();
    expect(parseLatestRelease([])).toBeNull();
    expect(parseLatestRelease({ tag_name: 'latest', html_url: 'https://github.com/x/y' })).toBeNull();
    expect(parseLatestRelease({ tag_name: 'v0.2.4', html_url: 'javascript:alert(1)' })).toBeNull();
    expect(parseLatestRelease({ html_url: 'https://github.com/x/y' })).toBeNull();
  });

  it('fetch 失败 / 非 2xx / 网络异常都返回 null（失败静默）', async () => {
    const ok = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ tag_name: 'v0.3.0', html_url: 'https://github.com/iamnowhere001/note/releases/tag/v0.3.0' }),
    });
    vi.stubGlobal('fetch', ok);
    await expect(fetchLatestRelease()).resolves.toMatchObject({ version: '0.3.0' });
    expect(ok).toHaveBeenCalledWith(LATEST_RELEASE_API, expect.objectContaining({ cache: 'no-store' }));

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: async () => ({}) }));
    await expect(fetchLatestRelease()).resolves.toBeNull();

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    await expect(fetchLatestRelease()).resolves.toBeNull();
  });
});
