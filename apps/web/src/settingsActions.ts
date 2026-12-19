/** 设置页回调组装：把登录/同步/导入导出等副作用从 App 组件中拆出，便于阅读与单测 */
import {
  deviceIdOf,
  fetchDevices,
  loginAccount,
  logoutAccount,
  revokeDevice,
  setupAccount,
  type DeviceInfo,
} from './api.ts';
import { COPY } from './copy.ts';
import type { LocalStorageNoteStore } from './store.ts';
import type { SettingsCallbacks, ThemeMode } from './types.ts';

export interface SettingsDeps {
  store: LocalStorageNoteStore;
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
    exportData() {
      const blob = new Blob([d.store.exportAll()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const dt = new Date();
      const stamp = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      a.href = url;
      a.download = `note-backup-${stamp}.json`;
      a.click();
      URL.revokeObjectURL(url);
      d.showToast('已导出备份文件');
    },
    importData(json) {
      try {
        const res = d.store.importAll(json);
        d.refresh();
        d.showToast(`已导入 ${res.notes} 张卡片`);
        d.scheduleSync();
      } catch (err) {
        d.showToast(err instanceof Error ? err.message : '导入失败');
      }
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
