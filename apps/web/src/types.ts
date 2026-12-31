import type { LocalNote, SyncProgress } from '@note/sync';
import type {
  DedupeUndo,
  DuplicateCleanupResult,
  DuplicateScanResult,
  DuplicateUndoResult,
} from './domain/notes/dedupe.ts';
import type { BackupImportMode, BackupImportPreview } from './domain/transfer/backupImport.ts';
import type { FlomoImportPreview } from './domain/transfer/flomo.ts';
import type { TagRenamePlan } from './domain/tags/tagRename.ts';

export type TagMenuAction = 'pin' | 'edit' | 'move' | 'deleteTag' | 'deleteTagAndNotes';

export interface TagDialogRequest {
  kind: 'edit' | 'move' | 'deleteTag' | 'deleteTagAndNotes';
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
  /** 已配置云端账号时为 true；仅本机时笔记菜单不提供「复制链接」 */
  canCopyLink: boolean;
}

/** 主题保存 / 重命名结果：失败时直接带用户可读文案，表单就地展示 */
export type TopicMutationResult = { ok: true; id?: string } | { ok: false; message: string };

export type ThemeMode = 'system' | 'light' | 'dark';

export interface SyncUiState {
  baseUrl: string;
  syncEnabled: boolean;
  sessionChecked: boolean;
  email: string | null;
  syncing: boolean;
  /** 同步进行中的进度（已推 / 剩余 / 阶段与已取回）；未在同步时为 null（ADR-0047） */
  progress: SyncProgress | null;
  lastSyncAt: number | null;
  pending: number;
  protocolTooOld: boolean;
  /** 登录已失效（401）：本机内容仍在，重新登录后自动继续（ADR-0066） */
  sessionExpired: boolean;
  error: string | null;
  devices: import('./api/api.ts').DeviceInfo[];
  lastBackupAt: number | null;
  backups: import('./api/api.ts').BackupInfo[];
  backupRunning: boolean;
}

/** 设置 · 导入导出与缓存页共用的本机数据概况 */
export interface DataSummary {
  /** 未删除的笔记数 */
  notes: number;
  /** 回收站里的笔记数 */
  trashed: number;
  /** 全部笔记引用的图片数 */
  attachments: number;
}

export type ExportResult = { ok: true; filename: string; bytes?: number } | { ok: false; message: string };

export type ImportResult =
  | {
      ok: true;
      notes: number;
      mode?: BackupImportMode;
      skipped?: number;
      restoredImages?: number;
      knowledgeBases?: number;
      documents?: number;
      missingImages?: number;
    }
  | { ok: false; message: string };

export interface SettingsCallbacks {
  setBaseUrl: (url: string) => void;
  setSyncEnabled: (enabled: boolean) => void;
  refreshSession: () => Promise<string | null>;
  login: (email: string, password: string) => Promise<string | null>;
  setup: (token: string, email: string, password: string) => Promise<string | null>;
  pairClaim: (linkOrToken: string) => Promise<string | null>;
  logout: () => Promise<void>;
  syncNow: () => void;
  refreshDevices: () => Promise<void>;
  revokeDevice: (id: string) => Promise<boolean>;
  changePassword: (newPassword: string) => Promise<string | null>;
  deleteAccount: (password: string) => Promise<string | null>;
  backupNow: () => void;
  refreshBackups: () => void;
  clearImageCache: () => Promise<number>;
  exportData: (options?: { includeProgress?: boolean }) => Promise<ExportResult>;
  inspectBackupImport: (data: string | Uint8Array) => Promise<BackupImportPreview>;
  importData: (data: string | Uint8Array, mode?: BackupImportMode) => Promise<ImportResult>;
  previewFlomoImport: (data: Uint8Array) => Promise<FlomoImportPreview>;
  importFlomo: (preview: FlomoImportPreview, onProgress?: (done: number, total: number) => void) => Promise<number>;
  scanDuplicates: () => DuplicateScanResult;
  dedupeNotes: () => DuplicateCleanupResult;
  undoDedupe: (undo: DedupeUndo) => DuplicateUndoResult;
  clearLocal: () => number;
  setTheme: (mode: ThemeMode) => void;
}

export type NotesList = LocalNote[];
