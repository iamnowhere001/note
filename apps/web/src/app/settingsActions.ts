/** 设置页回调组装：把登录/同步/导入导出等副作用从 App 组件中拆出，便于阅读与单测 */
import {
  changePassword as apiChangePassword,
  claimPairLink,
  deleteAccount as apiDeleteAccount,
  deviceIdOf,
  fetchDevices,
  loginAccount,
  logoutAccount,
  revokeDevice,
  setupAccount,
  type DeviceInfo,
} from '../api/api.ts';
import { parsePairLink } from './pairLink.ts';
import { COPY, exportedTo, flomoImported } from '../design/copy.ts';
import { SETTINGS_ACTION_COPY, flomoImportInterrupted } from '../design/settingsSyncCopy.ts';
import { switchDesktopStore } from './bootstrap.ts';
import { isDesktopStore } from '../store/store-desktop.ts';
import { normalizeOrigin } from '../api/desktopToken.ts';
import { downloadBytes } from '../domain/transfer/download.ts';
import { markExported } from '../domain/transfer/exportStamp.ts';
import { linkAttachmentsToNote } from '../domain/transfer/attachment-registry.ts';
import { cleanupDuplicateNotes, scanDuplicateNotes, undoDuplicateNotes } from './dedupeActions.ts';
import { isTauri, tauriInvoke } from './tauri.ts';
import { revealActionLabel } from './desktop.ts';
import { desktopMerged } from '../design/settingsCopy.ts';
import type { SettingsCallbacks, ThemeMode } from '../types.ts';
import type { WebNoteStore } from '../store/web-store.ts';
import type { SyncEngine } from '@note/sync';

export interface SettingsDeps {
  store: WebNoteStore;
  engine: SyncEngine;
  baseUrlRef: { current: string };
  setBaseUrl: (url: string) => void;
  setSyncEnabled: (enabled: boolean) => void;
  refreshSession: () => Promise<string | null>;
  setEmail: (email: string | null) => void;
  setDevices: (devices: DeviceInfo[]) => void;
  setProtocolTooOld: (v: boolean) => void;
  setSyncError: (e: string | null) => void;
  setLastSyncAt: (t: number | null) => void;
  setTheme: (mode: ThemeMode) => void;
  runSync: () => Promise<void>;
  refresh: () => void;
  scheduleSync: () => void;
  showToast: (message: string, actionLabel?: string, action?: () => void) => void;
  backupNow: () => void;
  refreshBackups: () => void;
  clearImageCache: () => Promise<number>;
  /** 桌面端切换本地库后通知 App 重新挂载（传入新的本地库实例） */
  onStoreSwitch: (next: WebNoteStore) => void;
}

const OFFLINE_HINT = SETTINGS_ACTION_COPY.offlineHint;

export function buildSettingsCallbacks(d: SettingsDeps): SettingsCallbacks {
  const base = () => d.baseUrlRef.current;

  /** 桌面端：登录/初始化成功后切到该服务器 origin 的本地库；从 local 首次带入时合并本机笔记 */
  const activateDesktopOrigin = async (rawBase: string): Promise<string | null> => {
    if (!isTauri()) return null;
    const origin = normalizeOrigin(rawBase);
    if (!origin) return SETTINGS_ACTION_COPY.originRequired;
    const current = d.store;
    if (isDesktopStore(current) && current.origin === origin) return null;
    try {
      const mergeFrom = isDesktopStore(current) && current.origin === 'local' ? current : null;
      const { store: next, merged } = await switchDesktopStore(origin, mergeFrom);
      d.onStoreSwitch(next);
      if (merged > 0) d.showToast(desktopMerged(merged));
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : SETTINGS_ACTION_COPY.switchStoreFailed;
    }
  };

  const applyBaseUrl = (url: string) => {
    const clean = url.trim() ? normalizeOrigin(url) : '';
    try {
      localStorage.setItem('note.serverBase', clean);
    } catch {
      // ignore
    }
    d.baseUrlRef.current = clean;
    d.setBaseUrl(clean);
    d.setDevices([]);
    d.setProtocolTooOld(false);
    d.setSyncError(null);
  };

  return {
    setBaseUrl: applyBaseUrl,
    setSyncEnabled(enabled) {
      d.setSyncEnabled(enabled);
    },
    refreshSession() {
      return d.refreshSession();
    },
    async login(em, pw) {
      try {
        const r = await loginAccount(base(), em, pw);
        if (!r.ok) return r.message ?? COPY.loginFailed;
        const switched = await activateDesktopOrigin(base());
        if (switched) return switched;
        d.setEmail(em.trim().toLowerCase());
        return null;
      } catch {
        return OFFLINE_HINT;
      }
    },
    async pairClaim(linkOrToken) {
      const parsed = parsePairLink(linkOrToken);
      if (!parsed) return SETTINGS_ACTION_COPY.pairLinkInvalid;
      if (parsed.baseUrl && parsed.baseUrl !== base()) applyBaseUrl(parsed.baseUrl);
      const target = parsed.baseUrl || base();
      try {
        const r = await claimPairLink(target, parsed.token);
        if (!r.ok) return r.message ?? SETTINGS_ACTION_COPY.pairLinkExpired;
        const switched = await activateDesktopOrigin(target);
        if (switched) return switched;
        const sessionEmail = await d.refreshSession();
        if (sessionEmail) d.setEmail(sessionEmail);
        return null;
      } catch {
        return OFFLINE_HINT;
      }
    },
    async setup(token, em, pw) {
      try {
        const r = await setupAccount(base(), {
          ...(token.trim() ? { setupToken: token.trim() } : {}),
          email: em,
          password: pw,
        });
        if (!r.ok) return r.message ?? SETTINGS_ACTION_COPY.setupFailed;
        const switched = await activateDesktopOrigin(base());
        if (switched) return switched;
        d.setEmail(em.trim().toLowerCase());
        return null;
      } catch {
        return OFFLINE_HINT;
      }
    },
    async logout() {
      await logoutAccount(base());
      d.setEmail(null);
      d.setDevices([]);
      d.setSyncError(null);
      d.setSyncEnabled(false);
      if (isTauri() && isDesktopStore(d.store) && d.store.origin !== 'local') {
        try {
          const { store: next } = await switchDesktopStore('local');
          d.onStoreSwitch(next);
        } catch {
          d.showToast(SETTINGS_ACTION_COPY.switchLocalFailed);
        }
      }
    },
    syncNow() {
      void d.runSync();
    },
    async refreshDevices() {
      d.setDevices(await fetchDevices(base()));
    },
    async revokeDevice(id) {
      const ok = await revokeDevice(base(), id).catch(() => false);
      if (!ok) return false;
      if (id === deviceIdOf()) {
        d.setEmail(null);
        d.setSyncEnabled(false);
      }
      const list = await fetchDevices(base()).catch(() => null);
      if (list) d.setDevices(list);
      return true;
    },
    async changePassword(newPassword) {
      try {
        const r = await apiChangePassword(base(), newPassword);
        return r.ok ? null : (r.message ?? COPY.passwordFailed);
      } catch {
        return OFFLINE_HINT;
      }
    },
    async deleteAccount(password) {
      try {
        const r = await apiDeleteAccount(base(), password);
        if (!r.ok) return r.message ?? COPY.deleteAccountFailed;
        d.store.clearAll();
        d.setEmail(null);
        d.setDevices([]);
        d.setSyncError(null);
        d.setSyncEnabled(false);
        d.setLastSyncAt(null);
        d.refresh();
        d.showToast(COPY.deleteAccountDone);
        if (isTauri() && isDesktopStore(d.store)) {
          try {
            const { store: next } = await switchDesktopStore('local');
            d.onStoreSwitch(next);
          } catch {
            // 留在当前库；重启后会按无 token 回到本地模式
          }
        }
        return null;
      } catch {
        return OFFLINE_HINT;
      }
    },
    backupNow() {
      d.backupNow();
    },
    refreshBackups() {
      d.refreshBackups();
    },
    clearImageCache() {
      return d.clearImageCache();
    },
    async exportData(options) {
      try {
        const now = Date.now();
        const includeProgress = options?.includeProgress !== false;
        const { backupFileName, exportZip } = await import('../domain/transfer/export.ts');
        const { collectDocsBundle } = await import('../domain/transfer/docs-bundle.ts');
        const progress = includeProgress
          ? (await import('../domain/transfer/progressBundle.ts')).collectProgressBundle(
              undefined,
              new Date(now).toISOString(),
            )
          : null;
        const bytes = await exportZip(d.store.exportSnapshot(), now, collectDocsBundle(d.store), progress);
        const filename = backupFileName(now, 'zip');
        if (isTauri()) {
          const path = await tauriInvoke<string>('save_backup', { filename, bytes: Array.from(bytes) });
          d.showToast(exportedTo(path), revealActionLabel(), () => {
            void tauriInvoke('reveal_in_finder', { path }).catch(() => d.showToast(SETTINGS_ACTION_COPY.revealFailed));
          });
        } else {
          downloadBytes(bytes, filename, 'application/zip');
        }
        markExported(now, { filename, bytes: bytes.length });
        return { ok: true, filename, bytes: bytes.length };
      } catch (err) {
        return { ok: false, message: err instanceof Error ? err.message : COPY.dataExportFailed };
      }
    },
    async inspectBackupImport(data) {
      const { inspectBackupForImport } = await import('../domain/transfer/backupImport.ts');
      return inspectBackupForImport(data, d.store.listNotes());
    },
    async importData(data, mode = 'replace') {
      try {
        const { importBackupIntoStore } = await import('../domain/transfer/backupImport.ts');
        const res = await importBackupIntoStore({ data, mode, store: d.store, engine: d.engine });
        d.refresh();
        d.scheduleSync();
        return { ok: true, ...res };
      } catch (err) {
        return { ok: false, message: err instanceof Error ? err.message : COPY.dataImportFailed };
      }
    },
    async previewFlomoImport(data) {
      const { parseFlomoSource, planFlomoImport } = await import('../domain/transfer/flomo.ts');
      const parsed = await parseFlomoSource(data);
      return planFlomoImport(parsed, d.store.listNotes());
    },
    async importFlomo(preview, onProgress) {
      let imported = 0;
      let imagesImported = 0;
      let imageFailures = 0;
      let processImage: ((blob: Blob) => Promise<{ record: { id: string } }>) | null = null;
      const total = preview.newCards.length;
      try {
        for (const card of preview.newCards) {
          const attachmentIds: string[] = [];
          if (card.assets.length > 0) {
            if (!processImage) {
              const mod = await import('../domain/transfer/image-process.ts');
              processImage = mod.processImageBlob;
            }
            for (const asset of card.assets) {
              try {
                const processed = await processImage(new Blob([asset.bytes as unknown as BlobPart]));
                attachmentIds.push(processed.record.id);
                imagesImported += 1;
              } catch {
                imageFailures += 1;
              }
            }
          }
          const created = d.engine.createNote({ content: card.content, createdAt: card.createdAt, attachmentIds });
          linkAttachmentsToNote(attachmentIds, created.id);
          imported += 1;
          onProgress?.(imported, total);
          // 每 10 张让出主线程，避免大批量导入卡住界面；推送分批由 SyncEngine 的 pushLimit 控制
          if (imported % 10 === 0) await new Promise<void>((resolve) => setTimeout(resolve, 0));
        }
      } catch (err) {
        d.refresh();
        d.scheduleSync();
        throw new Error(flomoImportInterrupted(imported, err instanceof Error ? err.message : COPY.localWriteFailed));
      }
      d.refresh();
      d.scheduleSync();
      d.showToast(flomoImported(imported, imagesImported, imageFailures));
      return imported;
    },
    scanDuplicates() {
      return scanDuplicateNotes(d.store);
    },
    dedupeNotes() {
      const result = cleanupDuplicateNotes(d.store, d.engine);
      if (result.removed > 0 || (result.undo?.keeperPatches.length ?? 0) > 0) {
        d.refresh();
        d.scheduleSync();
      }
      return result;
    },
    undoDedupe(undo) {
      const result = undoDuplicateNotes(d.store, d.engine, undo);
      if (result.restored > 0 || undo.keeperPatches.length > 0) {
        d.refresh();
        d.scheduleSync();
      }
      return result;
    },
    clearLocal() {
      const cleared = d.store.listNotes().length;
      d.store.clearAll();
      d.setLastSyncAt(null);
      d.refresh();
      d.scheduleSync();
      return cleared;
    },
    setTheme(mode) {
      d.setTheme(mode);
    },
  };
}
