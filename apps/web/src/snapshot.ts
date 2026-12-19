/** 本地库快照（导出/导入/迁移共用）：与 M0 localStorage 数据结构兼容。 */
import { DEFAULT_META, type LocalNote, type LocalSetting, type PendingMutation, type SyncMeta } from '@note/sync';

export interface StoreSnapshot {
  v: 1;
  notes: Record<string, LocalNote>;
  pending: Record<string, PendingMutation>;
  setting: LocalSetting | null;
  meta: SyncMeta;
}

export function emptySnapshot(): StoreSnapshot {
  return { v: 1, notes: {}, pending: {}, setting: null, meta: { ...DEFAULT_META } };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isLocalNote(v: unknown): v is LocalNote {
  if (!isRecord(v)) return false;
  return typeof v.id === 'string' && typeof v.content === 'string' && typeof v.createdAt === 'number';
}

/** 接受旧 JSON 备份、新 notes.json 与 localStorage 快照；格式不合法抛出中文错误 */
export function parseBackupJson(json: string): StoreSnapshot {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('不是有效的 note 备份文件');
  }
  if (!isRecord(parsed)) throw new Error('不是有效的 note 备份文件');
  const rawNotes = parsed.notes;
  let notes: Record<string, LocalNote>;
  if (Array.isArray(rawNotes)) {
    notes = {};
    for (const item of rawNotes) {
      if (!isLocalNote(item)) throw new Error('不是有效的 note 备份文件');
      notes[item.id] = item;
    }
  } else if (isRecord(rawNotes)) {
    notes = {};
    for (const [id, item] of Object.entries(rawNotes)) {
      if (!isLocalNote(item)) throw new Error('不是有效的 note 备份文件');
      notes[id] = item;
    }
  } else {
    throw new Error('不是有效的 note 备份文件');
  }

  const pending: Record<string, PendingMutation> = {};
  const rawPending = parsed.pending;
  if (Array.isArray(rawPending)) {
    for (const item of rawPending) {
      if (isRecord(item) && typeof item.noteId === 'string') pending[item.noteId] = item as unknown as PendingMutation;
    }
  } else if (isRecord(rawPending)) {
    for (const [noteId, item] of Object.entries(rawPending)) {
      if (isRecord(item)) pending[noteId] = item as unknown as PendingMutation;
    }
  }

  const rawSetting = parsed.setting;
  const setting = isRecord(rawSetting) ? (rawSetting as unknown as LocalSetting) : null;
  const rawMeta = isRecord(parsed.meta) ? (parsed.meta as Partial<SyncMeta>) : {};
  return { v: 1, notes, pending, setting, meta: { ...DEFAULT_META, ...rawMeta } };
}

export function serializeSnapshot(snapshot: StoreSnapshot, exportedAt: string): string {
  return JSON.stringify({ exportedAt, app: 'note', version: 1, ...snapshot }, null, 2);
}
