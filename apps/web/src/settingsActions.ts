/** 设置页回调组装：把登录/同步/导入导出等副作用从 App 组件中拆出，便于阅读与单测 */
import {
  changePassword as apiChangePassword,
  deleteAccount as apiDeleteAccount,
  deviceIdOf,
  fetchDevices,
  loginAccount,
  logoutAccount,
  revokeDevice,
  setupAccount,
  type DeviceInfo,
} from './api.ts';
import { COPY, exportedTo, flomoImported } from './copy.ts';
import { backupFileName, downloadBytes, exportZip, importBackup } from './export.ts';
import { isTauri, tauriInvoke } from './tauri.ts';
import type { SettingsCallbacks, ThemeMode } from './types.ts';
import type { WebNoteStore } from './web-store.ts';
import type { SyncEngine } from '@note/sync';

export interface SettingsDeps {
  store: WebNoteStore;
  engine: SyncEngine;
  baseUrlRef: { current: string };
  setBaseUrl: (url: string) => void;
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
  clearImageCache: () => void;
}

const OFFLINE_HINT = '无法连接服务器，请检查地址与网络。';

export function buildSettingsCallbacks(d: SettingsDeps): SettingsCallbacks {
  const base = () => d.baseUrlRef.current;
  return {
    setBaseUrl(url) {
      try {
        localStorage.setItem('note.serverBase', url);
      } catch {
        // ignore
      }
      d.baseUrlRef.current = url;
      d.setBaseUrl(url);
      d.setDevices([]);
      d.setProtocolTooOld(false);
      d.setSyncError(null);
    },
    async login(em, pw) {
      try {
        const r = await loginAccount(base(), em, pw);
        if (!r.ok) return r.message ?? COPY.loginFailed;
        d.setEmail(em.trim().toLowerCase());
        return null;
      } catch {
        return OFFLINE_HINT;
      }
    },
    async setup(token, em, pw) {
      try {
        const r = await setupAccount(base(), { setupToken: token, email: em, password: pw });
        if (!r.ok) return r.message ?? '初始化失败';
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
    },
    syncNow() {
      void d.runSync();
    },
    refreshDevices() {
      void fetchDevices(base()).then(d.setDevices).catch(() => d.setDevices([]));
    },
    async revokeDevice(id) {
      await revokeDevice(base(), id);
      if (id === deviceIdOf()) d.setEmail(null);
      d.setDevices(await fetchDevices(base()).catch(() => []));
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
        d.setLastSyncAt(null);
        d.refresh();
        d.showToast(COPY.deleteAccountDone);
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
      d.clearImageCache();
    },
    async exportData() {
      try {
        const bytes = await exportZip(d.store.exportSnapshot());
        const filename = backupFileName(Date.now(), 'zip');
        if (isTauri()) {
          const path = await tauriInvoke<string>('save_backup', { filename, bytes: Array.from(bytes) });
          d.showToast(exportedTo(path), COPY.revealInFinder, () => {
            void tauriInvoke('reveal_in_finder', { path }).catch(() => d.showToast('无法在访达中显示'));
          });
        } else {
          downloadBytes(bytes, filename, 'application/zip');
          d.showToast('已导出备份文件');
        }
      } catch (err) {
        d.showToast(err instanceof Error ? err.message : '导出失败');
      }
    },
    importData(data) {
      try {
        const snapshot = importBackup(data);
        const res = d.store.importSnapshot(snapshot);
        d.refresh();
        d.showToast(`已导入 ${res.notes} 张卡片`);
        d.scheduleSync();
      } catch (err) {
        d.showToast(err instanceof Error ? err.message : '导入失败');
      }
    },
    async previewFlomoImport(data) {
      const { parseFlomoSource, planFlomoImport } = await import('./flomo.ts');
      const parsed = await parseFlomoSource(data);
      return planFlomoImport(parsed, d.store.listNotes());
    },
    async importFlomo(preview) {
      let imported = 0;
      try {
        for (const card of preview.newCards) {
          d.engine.createNote({ content: card.content, createdAt: card.createdAt });
          imported += 1;
          // 每 10 张让出主线程，避免大批量导入卡住界面；推送分批由 SyncEngine 的 pushLimit 控制
          if (imported % 10 === 0) await new Promise<void>((resolve) => setTimeout(resolve, 0));
        }
      } catch (err) {
        d.refresh();
        d.scheduleSync();
        throw new Error(`已导入 ${imported} 张后中断：${err instanceof Error ? err.message : '本地写入失败'}`);
      }
      d.refresh();
      d.scheduleSync();
      d.showToast(flomoImported(imported));
      return imported;
    },
    clearLocal() {
      d.store.clearAll();
      d.setLastSyncAt(null);
      d.refresh();
      d.showToast('本地缓存已清空');
      d.scheduleSync();
    },
    setTheme(mode) {
      d.setTheme(mode);
    },
  };
}
