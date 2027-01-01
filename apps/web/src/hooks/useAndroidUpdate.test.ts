import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ANDROID_UPDATE_CHECK_DELAY_MS,
  androidUpdateSnapshot,
  checkAndroidUpdate,
  dismissAndroidUpdate,
  resetAndroidUpdate,
  startAndroidUpdateWatcher,
} from './useAndroidUpdate.ts';
import { resetRuntimeCache } from '../app/runtime.ts';

const invoke = vi.fn();
const fetchMock = vi.fn();

function release(version: string): unknown {
  return {
    tag_name: `v${version}`,
    html_url: `https://github.com/iamnowhere001/note/releases/tag/v${version}`,
    body: null,
    published_at: null,
  };
}

function stubPlatform(platform: string): void {
  vi.stubGlobal('document', {
    documentElement: { dataset: platform ? { platform } : {} },
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    visibilityState: 'visible',
  });
  vi.stubGlobal('window', {
    __TAURI_INTERNALS__: { invoke },
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
    setInterval: globalThis.setInterval,
    clearInterval: globalThis.clearInterval,
  });
  vi.stubGlobal('fetch', fetchMock);
}

beforeEach(() => {
  invoke.mockReset();
  fetchMock.mockReset();
  resetAndroidUpdate();
  resetRuntimeCache();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  resetRuntimeCache();
  resetAndroidUpdate();
});

describe('Android GitHub 更新检查（M185-05）', () => {
  it('非 Android 壳：不发网络请求、状态保持 idle，watcher 为空操作', async () => {
    stubPlatform('');
    await checkAndroidUpdate(true);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(androidUpdateSnapshot().phase).toBe('idle');
    const stop = startAndroidUpdateWatcher();
    stop();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('新版本更高 → available 带 Release 信息；已是最新 → latest；离线 → unknown（静默）', async () => {
    stubPlatform('android');
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => release('99.0.0') });
    await checkAndroidUpdate();
    expect(androidUpdateSnapshot().phase).toBe('available');
    expect(androidUpdateSnapshot().latest?.version).toBe('99.0.0');
    expect(androidUpdateSnapshot().latest?.url).toContain('/releases/tag/v99.0.0');

    resetAndroidUpdate();
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => release(__NOTE_VERSION__) });
    await checkAndroidUpdate();
    expect(androidUpdateSnapshot().phase).toBe('latest');

    resetAndroidUpdate();
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    await checkAndroidUpdate();
    expect(androidUpdateSnapshot().phase).toBe('unknown');
    expect(androidUpdateSnapshot().latest).toBeNull();
  });

  it('非强制检查只在 idle 时查一次；force=true 才重新请求；横幅可「先不用」收起', async () => {
    stubPlatform('android');
    fetchMock.mockResolvedValue({ ok: true, json: async () => release('99.0.0') });
    await checkAndroidUpdate();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await checkAndroidUpdate();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await checkAndroidUpdate(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    expect(androidUpdateSnapshot().dismissed).toBe(false);
    dismissAndroidUpdate();
    expect(androidUpdateSnapshot().dismissed).toBe(true);
  });

  it('启动检查延迟到首屏后执行，自动检查关闭时不请求', async () => {
    vi.useFakeTimers();
    stubPlatform('android');
    fetchMock.mockResolvedValue({ ok: true, json: async () => release('99.0.0') });
    const stop = startAndroidUpdateWatcher();
    expect(fetchMock).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(ANDROID_UPDATE_CHECK_DELAY_MS + 50);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(androidUpdateSnapshot().phase).toBe('available');
    stop();
  });
});
