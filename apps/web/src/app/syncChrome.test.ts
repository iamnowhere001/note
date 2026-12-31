import { describe, expect, it, vi } from 'vitest';
import { COPY } from '../design/copy.ts';
import { buildSyncChrome } from './syncChrome.ts';

const base = {
  protocolTooOld: false,
  email: 'owner@example.com',
  online: true,
  syncing: false,
  lastSyncAt: 100,
  sessionExpired: false,
  error: null as string | null,
};

describe('同步外壳 props（侧栏 / 顶栏）', () => {
  it('登录失效时状态文案、错误横幅与「重新登录」动作都显式生效', () => {
    const navigate = vi.fn();
    const runSync = vi.fn(async () => undefined);
    const chrome = buildSyncChrome({ ...base, email: null, sessionExpired: true, error: COPY.syncAuthExpired }, 3, {
      navigate,
      runSync,
    });
    expect(chrome.statusText).toBe('登录已失效 · 3 条待同步');
    expect(chrome.showError).toBe(true);
    expect(chrome.errorActionLabel).toBe(COPY.syncRelogin);
    expect(chrome.syncHint).toBe(COPY.syncRelogin);
    expect(chrome.syncDisabled).toBe(true);
    chrome.onErrorAction();
    expect(navigate).toHaveBeenCalledWith('#/settings/sync');
    expect(runSync).not.toHaveBeenCalled();
  });

  it('协议过旧动作是重新加载；一般同步错误的动作是重试', () => {
    const navigate = vi.fn();
    const runSync = vi.fn(async () => undefined);
    const outdated = buildSyncChrome({ ...base, protocolTooOld: true, error: COPY.syncOldClient }, 0, {
      navigate,
      runSync,
    });
    expect(outdated.errorActionLabel).toBe(COPY.reloadApp);
    expect(outdated.showError).toBe(true);
    const failed = buildSyncChrome({ ...base, error: COPY.syncNetworkRetry }, 2, { navigate, runSync });
    expect(failed.errorActionLabel).toBe(COPY.settingsRetry);
    expect(failed.showError).toBe(true);
    failed.onErrorAction();
    expect(runSync).toHaveBeenCalledTimes(1);
    expect(failed.statusText).toBe('2 条待同步');
  });

  it('未开启 / 未登录且未失效时保持仅本机且不显示错误横幅', () => {
    const chrome = buildSyncChrome({ ...base, email: null, error: COPY.syncNetworkRetry }, 0, {
      navigate: vi.fn(),
      runSync: vi.fn(async () => undefined),
    });
    expect(chrome.statusText).toBe(COPY.localOnly);
    expect(chrome.showError).toBe(false);
    expect(chrome.syncHint).toBe(COPY.localOnly);
    expect(chrome.syncDisabled).toBe(true);
  });
});
