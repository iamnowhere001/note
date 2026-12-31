import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseShareText } from './pwa.ts';

const WEB_ROOT = join(import.meta.dirname, '../..');

function pngSize(path: string): { width: number; height: number } {
  const buf = readFileSync(path);
  expect(buf.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

describe('PWA 清单、离线壳与分享目标', () => {
  it('manifest 可安装且声明图标与 GET share target', () => {
    const manifest = JSON.parse(readFileSync(join(WEB_ROOT, 'public/manifest.webmanifest'), 'utf8'));
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBe('/');
    expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(
      expect.arrayContaining(['192x192', '512x512']),
    );
    expect(manifest.share_target).toMatchObject({
      action: '/',
      method: 'GET',
      params: { text: 'text', title: 'title', url: 'url' },
    });
    // M173-02：长按图标快捷方式——写一条（首页输入台）与每日回顾
    expect(manifest.shortcuts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: '写一条', url: '/' }),
        expect.objectContaining({ name: '每日回顾', url: '/#/review' }),
      ]),
    );
    for (const shortcut of manifest.shortcuts as Array<{
      url: string;
      icons?: Array<{ src: string; sizes: string }>;
    }>) {
      expect(shortcut.url.startsWith('/')).toBe(true);
      expect(shortcut.icons?.[0]).toMatchObject({ src: '/icons/icon-192.png', sizes: '192x192' });
    }
    const sizes = manifest.icons.map((i: { src: string }) => [i.src, pngSize(join(WEB_ROOT, 'public', i.src))]);
    expect(sizes).toEqual(
      expect.arrayContaining([
        ['/icons/icon-192.png', { width: 192, height: 192 }],
        ['/icons/icon-512.png', { width: 512, height: 512 }],
      ]),
    );
    expect(pngSize(join(WEB_ROOT, 'public/icons/apple-touch-icon.png'))).toEqual({ width: 180, height: 180 });
  });

  it('index.html 引用 manifest、SVG/PNG 图标与 Apple 主屏元信息', () => {
    const html = readFileSync(join(WEB_ROOT, 'index.html'), 'utf8');
    expect(html).toContain('rel="manifest" href="/manifest.webmanifest"');
    expect(html).toContain('rel="icon" type="image/svg+xml" href="/icons/favicon.svg"');
    expect(html).toContain('rel="icon" type="image/png" href="/icons/icon-192.png"');
    expect(html).toContain('rel="apple-touch-icon" href="/icons/apple-touch-icon.png"');
    expect(html).toContain('name="apple-mobile-web-app-capable"');
    expect(readFileSync(join(WEB_ROOT, 'public/icons/favicon.svg'), 'utf8')).toContain('aria-label="note 应用图标"');
  });

  it('service worker 提供安装预缓存、离线导航回退与构建版本占位', () => {
    const sw = readFileSync(join(WEB_ROOT, 'public/sw.js'), 'utf8');
    expect(sw).toContain('__SW_BUILD__');
    expect(sw).toContain("fetch('/sw-assets.json'");
    expect(sw).toContain("addEventListener('install'");
    expect(sw).toContain("addEventListener('activate'");
    expect(sw).toContain("addEventListener('fetch'");
    expect(sw).toContain('caches.match(SHELL)');
  });

  it('service worker 安装预缓存限并发、核心壳必需、单资源失败不阻塞安装', () => {
    const sw = readFileSync(join(WEB_ROOT, 'public/sw.js'), 'utf8');
    expect(sw).not.toContain('cache.addAll');
    expect(sw).toMatch(/PRECACHE_CONCURRENCY = 4/);
    expect(sw).toContain('precacheLimited');
    expect(sw).toContain("const CORE = ['/', SHELL]");
    expect(sw).toMatch(/if \(required\) throw err/);
    expect(sw).toContain('self.skipWaiting()');
  });

  it('_headers 不对 service worker 与 manifest 长缓存', () => {
    const headers = readFileSync(join(WEB_ROOT, 'public/_headers'), 'utf8');
    for (const path of ['/sw.js', '/sw-assets.json', '/manifest.webmanifest']) {
      expect(headers).toContain(`${path}\n  Cache-Control: no-cache`);
    }
  });

  it('分享文本优先正文，其次标题与链接去重拼接，并限制长度', () => {
    expect(parseShareText('?text=%E4%B8%80%E5%8F%A5%E8%AF%9D&url=https%3A%2F%2Fexample.com')).toBe(
      '一句话\nhttps://example.com',
    );
    expect(parseShareText('?text=看%20https%3A%2F%2Fexample.com&url=https%3A%2F%2Fexample.com')).toBe(
      '看 https://example.com',
    );
    expect(parseShareText('?title=%E6%A0%87%E9%A2%98&url=https%3A%2F%2Fexample.com')).toBe('标题\nhttps://example.com');
    expect(parseShareText('?title=%E6%A0%87%E9%A2%98')).toBe('标题');
    expect(parseShareText('?url=https%3A%2F%2Fexample.com')).toBe('https://example.com');
    expect(parseShareText('?text=a'.padEnd(12000, 'a')).length).toBe(10000);
    expect(parseShareText('')).toBe('');
  });
});
