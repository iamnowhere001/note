/**
 * Android 原生入口落地（M185-05）：分享文本（ACTION_SEND）/ 静态快捷方式（compose · review · random）/
 * 每日回顾通知点按（route=review）都经 Kotlin 暂存 → `take_share_intent` / `take_launch_route` 取一次即清空。
 * 冷启由前端启动后 drain 一次；应用在前台时 Kotlin 调 `window.__noteNativeResume()` 立即再 drain。
 */
import { runtimeCapabilities } from './runtime.ts';
import { tauriInvoke } from './tauri.ts';

/** 与 Rust `MAX_SHARE_CHARS` 及 PWA `parseShareText` 上限一致（1 万字） */
export const MAX_SHARE_TEXT = 10000;

export type LaunchRoute = 'compose' | 'review' | 'random';
const LAUNCH_ROUTES: readonly LaunchRoute[] = ['compose', 'review', 'random'];

/** 纯函数：清洗 ACTION_SEND 纯文本——去首尾空白、截断到 1 万字，非字符串返回空串 */
export function normalizeShareIntentText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, MAX_SHARE_TEXT);
}

/** 纯函数：启动路由只认 compose / review / random，其余（含空白 / 未知值）返回 null */
export function normalizeLaunchRoute(raw: unknown): LaunchRoute | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return (LAUNCH_ROUTES as readonly string[]).includes(trimmed) ? (trimmed as LaunchRoute) : null;
}

/** 纯函数：启动路由 → hash（写一条回首页，由输入面板请求总线自动展开） */
export function routeHash(route: LaunchRoute): string {
  if (route === 'review') return '#/review';
  if (route === 'random') return '#/random';
  return '#/';
}

export interface NativeIntentDeps {
  navigate: (hash: string) => void;
  openComposer: () => void;
  prefill: (text: string) => void;
}

/**
 * 拉取原生暂存的分享文本与启动路由并落地（仅 Android 壳；IPC 失败安静忽略）。
 * 分享优先：有分享文本时回首页并预填（输入面板由预填自动展开），不再执行同批路由。
 */
export async function drainNativeIntents(deps: NativeIntentDeps): Promise<void> {
  if (!runtimeCapabilities().androidShell) return;
  const [shareRaw, routeRaw] = await Promise.all([
    tauriInvoke<unknown>('take_share_intent').catch(() => null),
    tauriInvoke<unknown>('take_launch_route').catch(() => null),
  ]);
  const text = normalizeShareIntentText(shareRaw);
  if (text) {
    deps.navigate('#/');
    deps.prefill(text);
    return;
  }
  const route = normalizeLaunchRoute(routeRaw);
  if (!route) return;
  deps.navigate(routeHash(route));
  if (route === 'compose') deps.openComposer();
}

declare global {
  interface Window {
    /** Kotlin 在 onNewIntent 收到分享 / 通知点按 / 快捷方式后调用（M185-05） */
    __noteNativeResume?: () => void;
  }
}

/** 把 drain 挂到 window（Kotlin evaluateJavascript 入口）；返回清理函数 */
export function installNativeResume(
  run: () => void,
  target: Window | undefined = typeof window === 'undefined' ? undefined : window,
): () => void {
  if (!target) return () => undefined;
  const handler = () => {
    run();
  };
  target.__noteNativeResume = handler;
  return () => {
    if (target.__noteNativeResume === handler) delete target.__noteNativeResume;
  };
}
