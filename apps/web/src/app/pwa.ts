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

export function canInstallPwa(): boolean {
  return deferredPrompt !== null;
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
