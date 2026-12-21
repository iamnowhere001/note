import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { CaptureApp } from './capture/CaptureApp.tsx';
import { bootWebStore, type BootPhase, type BootResult } from './app/bootstrap.ts';
import { guardDesktopInput, markRuntime } from './app/desktop.ts';
import { initPwaInstall, parseShareText, registerServiceWorker } from './app/pwa.ts';
import { parseSetupHash, rememberSetupToken } from './app/setupLink.ts';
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
  opening: '正在打开本地数据…',
  waiting: '另一个标签页正在使用本地数据，关闭它后这里会自动接管…',
  migrating: '正在迁移旧版本地数据…',
  ready: '正在打开本地数据…',
  fallback: '正在打开本地数据…',
};

const root = document.getElementById('root');
if (!root) throw new Error('找不到 #root 挂载点');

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
  // 一键部署的连接链接（#setup=令牌）：存进本次会话并把地址栏换成设置页，避免密钥留在 URL 里
  const setupToken = parseSetupHash(location.hash);
  if (setupToken) {
    rememberSetupToken(setupToken);
    history.replaceState(null, '', `${location.pathname}${location.search}#/settings`);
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
