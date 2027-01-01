import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetDesktopUpdate, checkDesktopUpdate, startDesktopUpdateWatcher } from './useDesktopUpdate.ts';
import { drainPendingNoteLink } from './useDesktopLinks.ts';
import { drainCaptureInbox, resetCaptureTagsCache, syncCaptureTags } from './useCaptureInbox.ts';
import { syncCaptureShortcut } from './useCaptureShortcut.ts';
import { pushReviewStatus, startReviewTraySync } from '../app/reviewStatusBridge.ts';
import { dictationAvailable, startSystemDictation, stopSystemDictation } from '../capture/dictation.ts';
import { resetRuntimeCache } from '../app/runtime.ts';

const invoke = vi.fn();

function stubShell(platform: 'android' | 'macos' | 'windows'): void {
  vi.stubGlobal('document', {
    documentElement: { dataset: { platform } },
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  vi.stubGlobal('window', { __TAURI_INTERNALS__: { invoke } });
}

beforeEach(() => {
  invoke.mockReset();
  invoke.mockResolvedValue(null);
  resetDesktopUpdate();
  resetCaptureTagsCache();
  resetRuntimeCache();
});

afterEach(() => {
  vi.unstubAllGlobals();
  resetRuntimeCache();
});

describe('桌面专属 hook 在 Android 壳下的门控（M185-03）', () => {
  it('Android：更新检查 / 启动监听 / 深链 / 快捷记录 / 快捷键 / 托盘 / 听写都不发 IPC', async () => {
    stubShell('android');
    await checkDesktopUpdate(true);
    const stopWatcher = startDesktopUpdateWatcher();
    stopWatcher();
    await drainPendingNoteLink(vi.fn());
    await drainCaptureInbox(vi.fn());
    syncCaptureTags([{ key: 'a', name: 'a', count: 1 }]);
    syncCaptureShortcut();
    await pushReviewStatus(true);
    const stopTray = startReviewTraySync();
    stopTray();
    expect(dictationAvailable()).toBe(false);
    await expect(startSystemDictation()).resolves.toEqual({ ok: false, started: false });
    await expect(stopSystemDictation()).resolves.toBeUndefined();
    expect(invoke).not.toHaveBeenCalled();
  });

  it('macOS 桌面：同一批入口照常发 IPC（证明门控只拦非桌面壳）', async () => {
    stubShell('macos');
    await checkDesktopUpdate(true);
    expect(invoke).toHaveBeenCalledWith('update_check', undefined);
    invoke.mockClear();
    await drainPendingNoteLink(vi.fn());
    expect(invoke).toHaveBeenCalledWith('take_pending_note', undefined);
    invoke.mockClear();
    await drainCaptureInbox(vi.fn());
    expect(invoke).toHaveBeenCalledWith('take_capture_items', undefined);
    invoke.mockClear();
    syncCaptureTags([{ key: 'a', name: 'a', count: 1 }]);
    expect(invoke).toHaveBeenCalledWith('set_capture_tags', { tags: [{ key: 'a', name: 'a', count: 1 }] });
    invoke.mockClear();
    syncCaptureShortcut();
    expect(invoke).toHaveBeenCalledWith('set_capture_shortcut', { accelerator: expect.any(String) });
    invoke.mockClear();
    await pushReviewStatus(true);
    expect(invoke).toHaveBeenCalledWith('set_review_status', { reviewed: true });
    expect(dictationAvailable()).toBe(true);
  });
});
