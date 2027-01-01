import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  drainNativeIntents,
  installNativeResume,
  normalizeLaunchRoute,
  normalizeShareIntentText,
  routeHash,
  MAX_SHARE_TEXT,
} from './nativeIntents.ts';
import { resetRuntimeCache } from './runtime.ts';

const invoke = vi.fn();

function stubAndroid(): void {
  vi.stubGlobal('document', { documentElement: { dataset: { platform: 'android' } } });
  vi.stubGlobal('window', { __TAURI_INTERNALS__: { invoke } });
}

function stubWeb(): void {
  vi.stubGlobal('document', { documentElement: { dataset: {} } });
  vi.stubGlobal('window', {});
}

beforeEach(() => {
  invoke.mockReset();
  resetRuntimeCache();
});
afterEach(() => {
  vi.unstubAllGlobals();
  resetRuntimeCache();
});

describe('Android 原生入口落地（M185-05）', () => {
  it('分享文本清洗：去首尾空白、截断到 1 万字、非字符串返回空串', () => {
    expect(normalizeShareIntentText('  看这条 https://example.com  ')).toBe('看这条 https://example.com');
    expect(normalizeShareIntentText('   \n ')).toBe('');
    expect(normalizeShareIntentText(null)).toBe('');
    expect(normalizeShareIntentText(123)).toBe('');
    expect(normalizeShareIntentText('字'.repeat(MAX_SHARE_TEXT + 20)).length).toBe(MAX_SHARE_TEXT);
  });

  it('启动路由只认 compose / review / random，大小写与未知值忽略，hash 映射正确', () => {
    expect(normalizeLaunchRoute('compose')).toBe('compose');
    expect(normalizeLaunchRoute(' review ')).toBe('review');
    expect(normalizeLaunchRoute('random')).toBe('random');
    expect(normalizeLaunchRoute('settings')).toBeNull();
    expect(normalizeLaunchRoute('')).toBeNull();
    expect(normalizeLaunchRoute(null)).toBeNull();
    expect(routeHash('compose')).toBe('#/');
    expect(routeHash('review')).toBe('#/review');
    expect(routeHash('random')).toBe('#/random');
  });

  it('Android 壳 drain：分享文本回首页并预填，同批路由不再执行；IPC 取一次即清空', async () => {
    stubAndroid();
    let pendingShare: string | null = '  分享的一段话 https://example.com ';
    let pendingRoute: string | null = 'review';
    invoke.mockImplementation((cmd: string) => {
      if (cmd === 'take_share_intent') {
        const value = pendingShare;
        pendingShare = null;
        return Promise.resolve(value);
      }
      if (cmd === 'take_launch_route') {
        const value = pendingRoute;
        pendingRoute = null;
        return Promise.resolve(value);
      }
      return Promise.resolve(null);
    });
    const deps = { navigate: vi.fn(), openComposer: vi.fn(), prefill: vi.fn() };
    await drainNativeIntents(deps);
    expect(deps.navigate).toHaveBeenCalledWith('#/');
    expect(deps.prefill).toHaveBeenCalledWith('分享的一段话 https://example.com');
    expect(deps.openComposer).not.toHaveBeenCalled();
    expect(invoke).toHaveBeenCalledWith('take_share_intent', undefined);
    expect(invoke).toHaveBeenCalledWith('take_launch_route', undefined);
    // 第二次 drain：已清空，不再预填 / 导航
    deps.navigate.mockClear();
    deps.prefill.mockClear();
    await drainNativeIntents(deps);
    expect(deps.navigate).not.toHaveBeenCalled();
    expect(deps.prefill).not.toHaveBeenCalled();
  });

  it('Android 壳 drain：写一条快捷方式回首页并请求打开输入面板；每日回顾直达 #/review', async () => {
    stubAndroid();
    let route: string | null = 'compose';
    invoke.mockImplementation((cmd: string) => {
      if (cmd === 'take_share_intent') return Promise.resolve(null);
      if (cmd === 'take_launch_route') {
        const value = route;
        route = null;
        return Promise.resolve(value);
      }
      return Promise.resolve(null);
    });
    const deps = { navigate: vi.fn(), openComposer: vi.fn(), prefill: vi.fn() };
    await drainNativeIntents(deps);
    expect(deps.navigate).toHaveBeenCalledWith('#/');
    expect(deps.openComposer).toHaveBeenCalledTimes(1);
    expect(deps.prefill).not.toHaveBeenCalled();

    route = 'review';
    invoke.mockClear();
    deps.navigate.mockClear();
    deps.openComposer.mockClear();
    await drainNativeIntents(deps);
    expect(deps.navigate).toHaveBeenCalledWith('#/review');
    expect(deps.openComposer).not.toHaveBeenCalled();
  });

  it('非 Android 壳：drain 不发 IPC；installNativeResume 挂到 window.__noteNativeResume 并可清理', async () => {
    stubWeb();
    const deps = { navigate: vi.fn(), openComposer: vi.fn(), prefill: vi.fn() };
    await drainNativeIntents(deps);
    expect(invoke).not.toHaveBeenCalled();
    expect(deps.navigate).not.toHaveBeenCalled();

    const target: { __noteNativeResume?: () => void } = {};
    const run = vi.fn();
    const uninstall = installNativeResume(run, target as unknown as Window);
    target.__noteNativeResume?.();
    expect(run).toHaveBeenCalledTimes(1);
    uninstall();
    expect(target.__noteNativeResume).toBeUndefined();
  });

  it('IPC 失败时安静忽略（不阻塞启动与记录）', async () => {
    stubAndroid();
    invoke.mockRejectedValue(new Error('not available'));
    const deps = { navigate: vi.fn(), openComposer: vi.fn(), prefill: vi.fn() };
    await expect(drainNativeIntents(deps)).resolves.toBeUndefined();
    expect(deps.navigate).not.toHaveBeenCalled();
  });
});
