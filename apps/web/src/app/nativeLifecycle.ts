/**
 * Android 原生生命周期桥（M196-01）：MainActivity 的 onResume 与 ConnectivityManager 回调
 * 通过 window 钩子进入前端；只在 Android 壳注册，其它平台不触碰 window。
 */
import { isAndroidShell } from './runtime.ts';

export interface NativeLifecycleHandlers {
  /** 应用回到前台（onResume） */
  onForeground: () => void;
  /** 系统网络可用性变化（ConnectivityManager） */
  onNetwork: (online: boolean) => void;
}

interface NetworkStatusBridge {
  isOnline?: () => boolean;
}

declare global {
  interface Window {
    /** Kotlin onResume 调用 */
    __noteNativeForeground?: () => void;
    /** Kotlin ConnectivityManager 回调调用 */
    __noteNativeNetwork?: (online: boolean) => void;
    /** Kotlin 注入的初始网络状态查询桥 */
    __noteNetworkStatus?: NetworkStatusBridge;
  }
}

/** 纯函数：读取原生网络桥的初始在线状态；没有桥时返回 null（交回 navigator.onLine） */
export function readNativeOnline(
  target: Window | undefined = typeof window === 'undefined' ? undefined : window,
): boolean | null {
  try {
    const bridge = target?.__noteNetworkStatus;
    if (!bridge || typeof bridge.isOnline !== 'function') return null;
    return Boolean(bridge.isOnline());
  } catch {
    return null;
  }
}

export function installNativeLifecycle(
  handlers: NativeLifecycleHandlers,
  target: Window | undefined = typeof window === 'undefined' ? undefined : window,
): { cleanup: () => void; initialOnline: boolean | null } {
  if (!target || !isAndroidShell()) return { cleanup: () => undefined, initialOnline: null };
  const onForeground = () => handlers.onForeground();
  const onNetwork = (online: boolean) => handlers.onNetwork(Boolean(online));
  target.__noteNativeForeground = onForeground;
  target.__noteNativeNetwork = onNetwork;
  return {
    initialOnline: readNativeOnline(target),
    cleanup: () => {
      if (target.__noteNativeForeground === onForeground) delete target.__noteNativeForeground;
      if (target.__noteNativeNetwork === onNetwork) delete target.__noteNativeNetwork;
    },
  };
}
