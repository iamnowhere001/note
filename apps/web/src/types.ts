import type { LocalNote } from '@note/sync';
import type { FlomoImportPreview } from './domain/transfer/flomo.ts';
import type { TagRenamePlan } from './domain/tags/tagRename.ts';

export type TagMenuAction = 'pin' | 'edit' | 'move' | 'delete';

export interface TagDialogRequest {
  kind: 'edit' | 'move' | 'delete';
  key: string;
}

export interface TagEditPayload {
  key: string;
  /** 需要改名时非空；只改图标时为 null */
  plan: TagRenamePlan | null;
  icon: string | null;
}

export interface NoteActions {
  onPin: (id: string) => void;
  onEdit: (id: string, content: string, attachmentIds?: string[]) => void;
  onDelete: (id: string) => void;
  onTag: (name: string) => void;
  /** 已配置云端账号时为 true；仅本机时卡片菜单不提供「复制链接」 */
  canCopyLink: boolean;
}

/** 主题保存 / 重命名结果：失败时直接带用户可读文案，表单就地展示 */
export type TopicMutationResult = { ok: true; id?: string } | { ok: false; message: string };

export type ThemeMode = 'system' | 'light' | 'dark';

export interface SyncUiState {
  baseUrl: string;
  email: string | null;
  syncing: boolean;
  lastSyncAt: number | null;
  pending: number;
  protocolTooOld: boolean;
  error: string | null;
  devices: import('./api/api.ts').DeviceInfo[];
  lastBackupAt: number | null;
  backups: import('./api/api.ts').BackupInfo[];
  backupRunning: boolean;
}

export interface SettingsCallbacks {
  setBaseUrl: (url: string) => void;
  login: (email: string, password: string) => Promise<string | null>;
  loginPasskey: () => Promise<string | null>;
  setup: (token: string, email: string, password: string) => Promise<string | null>;
  logout: () => Promise<void>;
  syncNow: () => void;
  refreshDevices: () => Promise<void>;
  revokeDevice: (id: string) => Promise<boolean>;
  changePassword: (newPassword: string) => Promise<string | null>;
  deleteAccount: (password: string) => Promise<string | null>;
  backupNow: () => void;
  refreshBackups: () => void;
  clearImageCache: () => void;
  exportData: () => void | Promise<void>;
  importData: (data: string | Uint8Array) => void;
  previewFlomoImport: (data: Uint8Array) => Promise<FlomoImportPreview>;
  importFlomo: (preview: FlomoImportPreview) => Promise<number>;
  clearLocal: () => void;
  setTheme: (mode: ThemeMode) => void;
}

export type NotesList = LocalNote[];
