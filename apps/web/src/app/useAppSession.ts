/**
 * 应用会话接线（M101-05 自 App.tsx 拆出）：同步引擎注册、设置回调汇总与图片缓存清理。
 * 返回 App 只用得到的同步视图字段（不把全部 setter 摊在组合根），副作用保持与拆分前一致。
 */
import { useCallback, useRef } from 'react';
import { clearAttachmentCache } from '../domain/transfer/attachment-blobs.ts';
import { attachmentMetaOf, isAttachmentReady } from '../domain/transfer/attachment-registry.ts';
import { storageClearedCache } from '../design/copy.ts';
import { useSync } from '../hooks/useSync.ts';
import { flushAttachments } from '../store/attachments.ts';
import type { WebNoteStore } from '../store/web-store.ts';
import type { ThemeMode } from '../types.ts';
import { buildSettingsCallbacks } from './settingsActions.ts';

export interface AppSessionInput {
  store: WebNoteStore;
  refresh: () => void;
  showToast: (message: string, actionLabel?: string, action?: () => void) => void;
  navigate: (hash: string) => void;
  setTheme: (mode: ThemeMode) => void;
  onStoreSwitch: (next: WebNoteStore) => void;
}

export function useAppSession({ store, refresh, showToast, navigate, setTheme, onStoreSwitch }: AppSessionInput) {
  const sync = useSync({
    store,
    refresh,
    showToast,
    flushAttachments,
    isAttachmentReady,
    attachmentMeta: attachmentMetaOf,
    openConflicts: () => navigate('#/conflicts'),
  });
  const {
    engine, baseUrl, setBaseUrl, syncEnabled, setSyncEnabled, sessionChecked, refreshSession,
    email, setEmail, online, syncing, progress: syncProgress, lastSyncAt, setLastSyncAt,
    protocolTooOld, setProtocolTooOld, syncError, setSyncError, sessionExpired, devices, setDevices,
    lastBackupAt, backups, backupRunning, refreshBackups, backupNow, runSync, scheduleSync,
  } = sync;

  const baseUrlRef = useRef(baseUrl);
  baseUrlRef.current = baseUrl;
  const clearImageCache = useCallback((): Promise<number> => {
    const cleared = store.clearImageCache();
    return clearAttachmentCache().then((n) => {
      refresh();
      return cleared + n;
    });
  }, [store, refresh]);
  const settingsCb = buildSettingsCallbacks({
    store, engine, baseUrlRef, setBaseUrl,
    setSyncEnabled, refreshSession,
    setEmail, setDevices, setProtocolTooOld, setSyncError, setLastSyncAt,
    setTheme, runSync, refresh, scheduleSync, showToast,
    backupNow, refreshBackups,
    onStoreSwitch,
    clearImageCache,
  });

  /** 存储满横幅的「清理缓存」：清本机图片缓存并提示释放数量 */
  const onClearImageCache = useCallback(() => {
    const cleared = store.clearImageCache();
    void clearAttachmentCache().then((n) => {
      refresh();
      showToast(storageClearedCache(cleared + n));
    });
  }, [store, refresh, showToast]);

  const syncView = {
    baseUrl, syncEnabled, sessionChecked, email, online, syncing,
    progress: syncProgress, lastSyncAt, protocolTooOld, sessionExpired, error: syncError,
    devices, lastBackupAt, backups, backupRunning,
  };
  return { engine, syncView, runSync, scheduleSync, settingsCb, onClearImageCache };
}