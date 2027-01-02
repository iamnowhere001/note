/** PWA：Service Worker 注册、分享目标文本解析与安装提示管理（非 Tauri 环境生效） */
import { runtimeCapabilities } from './runtime.ts';

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || runtimeCapabilities().localIpc) return;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
}

/** 解析 GET share target 参数（title / text / url）：优先正文，其次标题+链接，最多 1 万字 */
export function parseShareText(search: string): string {
  const params = new URLSearchParams(search);
  const text = (params.get('text') ?? '').trim();
  const url = (params.get('url') ?? '').trim();
  const title = (params.get('title') ?? '').trim();
  const parts: string[] = [];
  if (text) {
    parts.push(text);
    if (url && !text.includes(url)) parts.push(url);
  } else if (title && url) {
    if (!url.includes(title)) parts.push(title);
    parts.push(url);
  } else if (title || url) {
    parts.push(title || url);
  }
  return parts.join('\n').slice(0, 10000);
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

export function initPwaInstall(): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    notify();
  });
}

/**
 * 安装到主屏的四种处境（M199-01）：
 * - installed：已从主屏 / 程序坞以独立窗口打开，不再引导
 * - prompt：浏览器给出了安装事件（Chromium 系），可直接弹系统安装确认
 * - ios-guide：iOS / iPadOS 没有安装事件，只能照「分享 → 添加到主屏幕」手动添加
 * - safari-guide：macOS Safari 没有安装事件，走「文件 → 添加到程序坞」
 * - in-app：微信 / QQ / 钉钉等内置浏览器不能添加到主屏，需先换到系统浏览器
 * - unavailable：其余浏览器（Firefox 等）不提供安装入口
 */
export type PwaInstallState = 'installed' | 'prompt' | 'ios-guide' | 'safari-guide' | 'in-app' | 'unavailable';

export interface PwaInstallEnv {
  userAgent: string;
  platform: string;
  maxTouchPoints: number;
  /** 独立窗口打开（display-mode: standalone 或 iOS navigator.standalone） */
  standalone: boolean;
  /** 已收到 beforeinstallprompt */
  hasPrompt: boolean;
}

/** App 内置浏览器的 UA 标记（不能添加到主屏，先引导换到系统浏览器） */
const IN_APP_BROWSER =
  /MicroMessenger|MQQBrowser|QQ\/|DingTalk|Weibo|AlipayClient|BytedanceWebview|Douyin|XiaoHongShu/i;
/** 桌面 Safari：Macintosh + Safari/，且不是 Chromium / Firefox 内核 */
const MAC_SAFARI = /Macintosh/;
const SAFARI_ENGINE = /Safari\//;
const OTHER_DESKTOP = /Chrome\/|Chromium\/|Edg\/|OPR\/|Firefox\//;

/** 纯函数：按浏览器环境判定安装引导形态（优先级：已安装 > 有安装事件 > 内置浏览器 > iOS > macOS Safari） */
export function detectPwaInstallState(env: PwaInstallEnv): PwaInstallState {
  if (env.standalone) return 'installed';
  if (env.hasPrompt) return 'prompt';
  const ua = env.userAgent;
  if (IN_APP_BROWSER.test(ua)) return 'in-app';
  const ios = /iPhone|iPad|iPod/i.test(ua) || (env.platform === 'MacIntel' && env.maxTouchPoints > 1);
  if (ios) return 'ios-guide';
  if (MAC_SAFARI.test(ua) && SAFARI_ENGINE.test(ua) && !OTHER_DESKTOP.test(ua)) return 'safari-guide';
  return 'unavailable';
}

function readStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  return typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches;
}

/** 当前浏览器环境下的安装引导形态（浏览器不支持或非浏览器环境回落为 unavailable） */
export function pwaInstallState(): PwaInstallState {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'unavailable';
  return detectPwaInstallState({
    userAgent: navigator.userAgent ?? '',
    platform: navigator.platform ?? '',
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    standalone: readStandalone(),
    hasPrompt: deferredPrompt !== null,
  });
}

export function subscribePwaInstall(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function promptPwaInstall(): Promise<void> {
  const event = deferredPrompt;
  if (!event) return;
  deferredPrompt = null;
  notify();
  await event.prompt();
  try {
    await event.userChoice;
  } catch {
    // 用户取消或浏览器不支持时忽略
  }
}
