import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { detectPwaInstallState, parseShareText, type PwaInstallEnv } from './pwa.ts';

const WEB_ROOT = join(import.meta.dirname, '../..');

function pngSize(path: string): { width: number; height: number } {
  const buf = readFileSync(path);
  expect(buf.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

const UA = {
  iphoneSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  iphoneChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.0.0 Mobile/15E148 Safari/604.1',
  ipadDesktopMode:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
  wechatIphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.49(0x18003137) NetType/WIFI Language/zh_CN',
  wechatAndroid:
    'Mozilla/5.0 (Linux; Android 14; 23127PN0CC Build/UKQ1.230804.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/116.0.0.0 Mobile Safari/537.36 MicroMessenger/8.0.49.2600(0x28003153) WeChat/arm64',
  macSafari:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  macChrome:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  macFirefox: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:132.0) Gecko/20100101 Firefox/132.0',
  winChrome:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};

function env(patch: Partial<PwaInstallEnv>): PwaInstallEnv {
  return {
    userAgent: UA.winChrome,
    platform: 'Win32',
    maxTouchPoints: 0,
    standalone: false,
    hasPrompt: false,
    ...patch,
  };
}

describe('PWA 清单、离线壳与分享目标', () => {
  it('manifest 可安装且声明图标与 GET share target', () => {
    const manifest = JSON.parse(readFileSync(join(WEB_ROOT, 'public/manifest.webmanifest'), 'utf8'));
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBe('/');
    expect(manifest.id).toBe('/');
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
    // M199-01：图标按 any（圆角主版）与 maskable（满版方形）分开声明，不再合写 any maskable
    const icons = manifest.icons as Array<{ src: string; sizes: string; purpose: string }>;
    expect(icons.map((i) => i.purpose)).not.toContain('any maskable');
    expect(icons.filter((i) => i.purpose === 'any').map((i) => i.src)).toEqual([
      '/icons/icon-192.png',
      '/icons/icon-512.png',
    ]);
    expect(icons.filter((i) => i.purpose === 'maskable').map((i) => i.src)).toEqual([
      '/icons/icon-maskable-192.png',
      '/icons/icon-maskable-512.png',
    ]);
    for (const icon of icons) {
      const [width, height] = icon.sizes.split('x').map(Number);
      expect(pngSize(join(WEB_ROOT, 'public', icon.src)), icon.src).toEqual({ width, height });
    }
    expect(pngSize(join(WEB_ROOT, 'public/icons/apple-touch-icon.png'))).toEqual({ width: 180, height: 180 });
  });

  it('index.html 为每个 iOS 设备尺寸声明浅 / 深两张主屏启动图，且 PNG 尺寸与媒体查询一致', () => {
    const html = readFileSync(join(WEB_ROOT, 'index.html'), 'utf8');
    const tags = [...html.matchAll(/<link\b[^>]*rel="apple-touch-startup-image"[^>]*>/g)].map((match) => match[0]);
    expect(tags.length).toBeGreaterThanOrEqual(40);
    const keys = new Set<string>();
    const devices = new Map<string, { light: boolean; dark: boolean }>();
    for (const tag of tags) {
      const href = /href="([^"]+)"/.exec(tag)?.[1];
      const media = /media="([^"]+)"/.exec(tag)?.[1];
      if (!href || !media) throw new Error(`启动图链接缺 href 或 media：${tag}`);
      const file = /^\/splash\/apple-splash-(\d+)x(\d+)(-dark)?\.png$/.exec(href);
      if (!file) throw new Error(`启动图路径不合规：${href}`);
      const width = Number(file[1]);
      const height = Number(file[2]);
      const dark = Boolean(file[3]);
      expect(pngSize(join(WEB_ROOT, 'public', href)), href).toEqual({ width, height });
      const deviceWidth = /\(device-width: (\d+)px\)/.exec(media)?.[1];
      const deviceHeight = /\(device-height: (\d+)px\)/.exec(media)?.[1];
      const ratio = /\(-webkit-device-pixel-ratio: (\d+(?:\.\d+)?)\)/.exec(media)?.[1];
      if (!deviceWidth || !deviceHeight || !ratio) throw new Error(`媒体查询缺尺寸或像素比：${media}`);
      expect(Number(deviceWidth) * Number(ratio)).toBe(width);
      expect(Number(deviceHeight) * Number(ratio)).toBe(height);
      expect(media).toContain('(orientation: portrait)');
      expect(media.includes('(prefers-color-scheme: dark)')).toBe(dark);
      const deviceKey = `${deviceWidth}x${deviceHeight}@${ratio}`;
      const key = `${deviceKey}:${dark ? 'dark' : 'light'}`;
      expect(keys.has(key), key).toBe(false);
      keys.add(key);
      const device = devices.get(deviceKey) ?? { light: false, dark: false };
      if (dark) device.dark = true;
      else device.light = true;
      devices.set(deviceKey, device);
    }
    for (const [device, seen] of devices) {
      expect(seen, device).toEqual({ light: true, dark: true });
    }
  });

  it('安装引导形态：独立窗口优先，其次安装事件，再按 iOS / 内置浏览器 / macOS Safari 分流', () => {
    expect(detectPwaInstallState(env({ userAgent: UA.iphoneSafari, platform: 'iPhone', standalone: true }))).toBe(
      'installed',
    );
    expect(
      detectPwaInstallState(env({ userAgent: UA.iphoneSafari, platform: 'iPhone', standalone: true, hasPrompt: true })),
    ).toBe('installed');
    expect(detectPwaInstallState(env({ userAgent: UA.winChrome, hasPrompt: true }))).toBe('prompt');
    expect(detectPwaInstallState(env({ userAgent: UA.iphoneSafari, platform: 'iPhone', maxTouchPoints: 5 }))).toBe(
      'ios-guide',
    );
    expect(detectPwaInstallState(env({ userAgent: UA.iphoneChrome, platform: 'iPhone', maxTouchPoints: 5 }))).toBe(
      'ios-guide',
    );
    // iPadOS 13+ 的 Safari 默认桌面 UA：MacIntel + 多点触控
    expect(detectPwaInstallState(env({ userAgent: UA.ipadDesktopMode, platform: 'MacIntel', maxTouchPoints: 5 }))).toBe(
      'ios-guide',
    );
    expect(detectPwaInstallState(env({ userAgent: UA.wechatIphone, platform: 'iPhone', maxTouchPoints: 5 }))).toBe(
      'in-app',
    );
    expect(detectPwaInstallState(env({ userAgent: UA.wechatAndroid, platform: 'Linux armv81' }))).toBe('in-app');
    expect(detectPwaInstallState(env({ userAgent: UA.macSafari, platform: 'MacIntel' }))).toBe('safari-guide');
    expect(detectPwaInstallState(env({ userAgent: UA.macSafari, platform: 'MacIntel', maxTouchPoints: 1 }))).toBe(
      'safari-guide',
    );
    expect(detectPwaInstallState(env({ userAgent: UA.macChrome, platform: 'MacIntel' }))).toBe('unavailable');
    expect(detectPwaInstallState(env({ userAgent: UA.macFirefox, platform: 'MacIntel' }))).toBe('unavailable');
    expect(detectPwaInstallState(env({ userAgent: UA.winChrome, platform: 'Win32' }))).toBe('unavailable');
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
