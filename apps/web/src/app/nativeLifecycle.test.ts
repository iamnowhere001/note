import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetRuntimeCache } from './runtime.ts';
import { installNativeLifecycle, readNativeOnline } from './nativeLifecycle.ts';

function stubPlatform(platform: string): void {
  vi.stubGlobal('document', { documentElement: { dataset: { platform } } });
}

describe('Android 原生生命周期桥（M196-01）', () => {
  beforeEach(() => {
    resetRuntimeCache();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    resetRuntimeCache();
  });

  it('Android：注册前台与网络回调，初始在线状态读原生桥，清理后移除', () => {
    stubPlatform('android');
    const target = {
      __noteNetworkStatus: { isOnline: () => false },
    } as unknown as Window;
    const onForeground = vi.fn();
    const onNetwork = vi.fn();
    const { cleanup, initialOnline } = installNativeLifecycle({ onForeground, onNetwork }, target);
    expect(initialOnline).toBe(false);
    target.__noteNativeForeground?.();
    target.__noteNativeNetwork?.(true);
    target.__noteNativeNetwork?.(false);
    expect(onForeground).toHaveBeenCalledTimes(1);
    expect(onNetwork.mock.calls).toEqual([[true], [false]]);
    cleanup();
    expect(target.__noteNativeForeground).toBeUndefined();
    expect(target.__noteNativeNetwork).toBeUndefined();
  });

  it('非 Android 平台：不注册 window 钩子；无桥时初始在线状态为 null', () => {
    stubPlatform('macos');
    const target = {} as Window;
    const onForeground = vi.fn();
    const { cleanup, initialOnline } = installNativeLifecycle({ onForeground, onNetwork: vi.fn() }, target);
    expect(initialOnline).toBeNull();
    expect(target.__noteNativeForeground).toBeUndefined();
    expect(target.__noteNativeNetwork).toBeUndefined();
    expect(() => cleanup()).not.toThrow();
    expect(readNativeOnline(target)).toBeNull();
  });

  it('原生桥抛错时安静回退为 null', () => {
    stubPlatform('android');
    const target = {
      __noteNetworkStatus: {
        isOnline: () => {
          throw new Error('bridge gone');
        },
      },
    } as unknown as Window;
    expect(readNativeOnline(target)).toBeNull();
  });
});
