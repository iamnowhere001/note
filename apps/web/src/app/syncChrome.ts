/** 同步状态 → 侧栏 / 顶栏外壳 props（ADR-0066：登录失效也显式显示错误与下一步动作） */
import { COPY, syncStatusText } from '../design/copy.ts';
import type { SyncUiState } from '../types.ts';

type SyncChromeState = Pick<
  SyncUiState,
  'protocolTooOld' | 'email' | 'syncing' | 'lastSyncAt' | 'sessionExpired' | 'error'
> & { online: boolean };

export interface SyncChromeHandlers {
  navigate: (hash: string) => void;
  runSync: () => Promise<void>;
}

export function buildSyncChrome(sync: SyncChromeState, pending: number, handlers: SyncChromeHandlers) {
  const { protocolTooOld, email, online, syncing, lastSyncAt, sessionExpired, error } = sync;
  const statusText = syncStatusText({ protocolTooOld, email, online, syncing, pending, lastSyncAt, sessionExpired });
  const showError = error !== null && (email !== null || sessionExpired);
  const action = protocolTooOld ? 'reload' : sessionExpired ? 'relogin' : 'retry';
  const errorActionLabel =
    action === 'reload' ? COPY.reloadApp : action === 'relogin' ? COPY.syncRelogin : COPY.settingsRetry;
  const onErrorAction = () => {
    if (action === 'reload') window.location.reload();
    else if (action === 'relogin') handlers.navigate('#/settings/sync');
    else void handlers.runSync();
  };
  const syncHint = syncing
    ? COPY.syncSyncing
    : sessionExpired
      ? COPY.syncRelogin
      : !email
        ? COPY.localOnly
        : !online
          ? COPY.offline
          : COPY.syncNow;
  const syncDisabled = !email || !online || syncing;
  return { statusText, syncHint, syncDisabled, showError, errorActionLabel, onErrorAction };
}
