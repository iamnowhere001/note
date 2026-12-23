import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { CaptureApp } from './capture/CaptureApp.tsx';
import { bootWebStore, type BootPhase, type BootResult } from './app/bootstrap.ts';
import { BOOT_COPY } from './design/copy.ts';
import { guardDesktopInput, markRuntime } from './app/desktop.ts';
import { initPwaInstall, parseShareText, registerServiceWorker } from './app/pwa.ts';
import './styles.css';

type BootStore = BootResult['store'];
type BootMeta = BootResult['meta'];

declare global {
  interface Window {
    /** 测试与诊断只读入口：E2E 用它断言真实 SQLite/OPFS 路径、热启动耗时与 sahpool 扩容 */
    __noteTest?: { store: BootStore; meta: BootMeta };
  }
}

const BOOT_TEXT: Record<BootPhase, string> = {
  opening: BOOT_COPY.opening,
  waiting: BOOT_COPY.waiting,
  migrating: BOOT_COPY.migrating,
  ready: BOOT_COPY.ready,
  fallback: BOOT_COPY.fallback,
};

const root = document.getElementById('root');
if (!root) throw new Error(BOOT_COPY.rootMissing);

const bootEl = document.getElementById('boot');

async function start(): Promise<void> {
  markRuntime();
  guardDesktopInput();
  // 快捷记录小窗（Tauri 第二窗口，ADR-0010）：轻量界面，不启动本地库
  if (new URLSearchParams(location.search).get('window') === 'capture') {
    bootEl?.remove();
    createRoot(root as HTMLElement).render(
      <StrictMode>
        <CaptureApp />
      </StrictMode>,
    );
    return;
  }
  // PWA：分享目标参数先取出并从地址栏清掉，避免刷新时重复分享
  const shareText = parseShareText(location.search);
  if (shareText) history.replaceState(null, '', `${location.pathname}${location.hash}`);
  initPwaInstall();
  registerServiceWorker();
  const result = await bootWebStore((phase) => {
    if (bootEl) bootEl.textContent = BOOT_TEXT[phase];
  });
  const html = document.documentElement;
  html.dataset.noteBoot = result.phase;
  html.dataset.noteStore = result.store.kind;
  html.dataset.noteBootMs = String(Math.round(result.meta.durationMs));
  html.dataset.noteWaited = String(result.meta.waited);
  html.dataset.noteAttempts = String(result.meta.attempts);
  html.dataset.noteCapacity = String(result.meta.capacity);
  window.__noteTest = { store: result.store, meta: result.meta };
  bootEl?.remove();
  createRoot(root as HTMLElement).render(
    <StrictMode>
      <App store={result.store} bootPhase={result.phase} bootReason={result.reason} shareText={shareText || undefined} />
    </StrictMode>,
  );
}

void start();
