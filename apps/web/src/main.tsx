import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './app/ErrorBoundary.tsx';
import { bootWebStore, type BootPhase, type BootResult } from './app/bootstrap.ts';
import { BOOT_COPY } from './design/copy.ts';
import { guardDesktopInput, markRuntime } from './app/desktop.ts';
import { initSafeArea } from './app/safeArea.ts';
import { installBackHandler } from './app/backStack.ts';
import { initPwaInstall, parseShareText, registerServiceWorker } from './app/pwa.ts';
import { preloadView } from './app/lazyViews.ts';
import { viewIdForRoute } from './app/routeView.ts';
import { parseHash } from './app/router.ts';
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
const bootTextEl = document.getElementById('boot-text');

function setBootPhase(phase: BootPhase): void {
  if (bootTextEl) bootTextEl.textContent = BOOT_TEXT[phase];
  else if (bootEl) bootEl.textContent = BOOT_TEXT[phase];
}

async function start(): Promise<void> {
  markRuntime();
  initSafeArea();
  installBackHandler();
  guardDesktopInput();
  // 快捷记录小窗（Tauri 第二窗口，ADR-0010）：轻量界面，不启动本地库
  if (new URLSearchParams(location.search).get('window') === 'capture') {
    bootEl?.remove();
    // 快捷记录小窗按需加载：主窗口首屏不解析抓取界面的组件与文案
    const { CaptureApp } = await import('./capture/CaptureApp.tsx');
    createRoot(root as HTMLElement).render(
      <StrictMode>
        <ErrorBoundary>
          <CaptureApp />
        </ErrorBoundary>
      </StrictMode>,
    );
    return;
  }
  // PWA：分享目标参数先取出并从地址栏清掉，避免刷新时重复分享
  const shareText = parseShareText(location.search);
  if (shareText) history.replaceState(null, '', `${location.pathname}${location.hash}`);
  initPwaInstall();
  registerServiceWorker();
  // 深链直达懒加载视图（如 #/settings）：分块下载与本地库启动并行，避免首帧挂起后再按约 300ms 重试揭示
  const initialView = viewIdForRoute(parseHash(location.hash));
  if (initialView) void preloadView(initialView);
  const result = await bootWebStore(setBootPhase);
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
      <ErrorBoundary>
        <App
          store={result.store}
          bootPhase={result.phase}
          bootReason={result.reason}
          shareText={shareText || undefined}
        />
      </ErrorBoundary>
    </StrictMode>,
  );
}

void start();
