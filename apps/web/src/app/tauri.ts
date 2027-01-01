/** Tauri 桌面壳桥：直接使用注入的 __TAURI_INTERNALS__，不把 @tauri-apps/api 打进 Web bundle。 */

interface TauriInternals {
  invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T>;
  transformCallback?(callback: (event: unknown) => void, once?: boolean): number;
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: TauriInternals;
  }
}

// api 层（http / accountApi）按分层守卫只允许依赖平台桥 `app/tauri.ts`，能力层查询从这里转出（M185-03）
export { hasLocalIpc, runtimePlatform, type RuntimePlatform } from './runtime.ts';

export function isTauri(): boolean {
  return typeof window !== 'undefined' && typeof window.__TAURI_INTERNALS__?.invoke === 'function';
}

export function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const internals = window.__TAURI_INTERNALS__;
  if (!internals) return Promise.reject(new Error('当前不在桌面端'));
  return internals.invoke<T>(cmd, args);
}

/** 笔记链接：桌面端用 `note://note/<id>` 深链（点击唤起应用并定位笔记），Web 端保持原页面 URL。 */
export function noteLink(id: string): string {
  if (isTauri()) return `note://note/${encodeURIComponent(id)}`;
  return `${location.origin}${location.pathname}#/note/${encodeURIComponent(id)}`;
}

/**
 * 监听 Tauri 事件（薄封装 `plugin:event|listen`，不引入 @tauri-apps/api）。
 * 回调收到事件 payload；非桌面端或监听失败时返回空取消函数。
 */
export async function tauriListen<T>(event: string, handler: (payload: T) => void): Promise<() => void> {
  const internals = window.__TAURI_INTERNALS__;
  if (!internals?.transformCallback) return () => undefined;
  const handlerId = internals.transformCallback((raw: unknown) => {
    const envelope = raw as { payload?: T } | null;
    handler(envelope && typeof envelope === 'object' && 'payload' in envelope ? (envelope.payload as T) : (raw as T));
  });
  try {
    const eventId = await internals.invoke<number>('plugin:event|listen', {
      event,
      target: { kind: 'Any' },
      handler: handlerId,
    });
    return () => {
      void internals.invoke('plugin:event|unlisten', { event, eventId }).catch(() => undefined);
    };
  } catch {
    return () => undefined;
  }
}
