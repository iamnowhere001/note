/**
 * 同步节奏事件源（M196-01）：把前台恢复、网络变化与 Android 原生生命周期桥
 * 统一成一组回调，供 useSync 编排；只在挂载期间监听，卸载时全部摘除。
 */
import { installNativeLifecycle, type NativeLifecycleHandlers } from './nativeLifecycle.ts';

export interface SyncRhythmHandlers extends NativeLifecycleHandlers {
  /** 首次挂载时原生桥给出的在线状态（没有桥时不调用） */
  onInitialOnline?: (online: boolean) => void;
  target?: Window;
  doc?: Document;
}

export function installSyncRhythm(handlers: SyncRhythmHandlers): () => void {
  const target = handlers.target ?? window;
  const doc = handlers.doc ?? document;
  const foreground = () => {
    if (doc.visibilityState === 'visible') handlers.onForeground();
  };
  const onOnline = () => handlers.onNetwork(true);
  const onOffline = () => handlers.onNetwork(false);
  const native = installNativeLifecycle({ onForeground: foreground, onNetwork: handlers.onNetwork }, target);
  if (native.initialOnline !== null) handlers.onInitialOnline?.(native.initialOnline);
  target.addEventListener('online', onOnline);
  target.addEventListener('offline', onOffline);
  target.addEventListener('focus', foreground);
  target.addEventListener('pageshow', foreground);
  doc.addEventListener('visibilitychange', foreground);
  return () => {
    native.cleanup();
    target.removeEventListener('online', onOnline);
    target.removeEventListener('offline', onOffline);
    target.removeEventListener('focus', foreground);
    target.removeEventListener('pageshow', foreground);
    doc.removeEventListener('visibilitychange', foreground);
  };
}
