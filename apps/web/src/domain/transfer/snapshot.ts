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

function isNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/** 补齐缺失字段并丢弃非法值（旧版备份或缺字段的手改文件不应让界面渲染崩溃） */
function normalizeNote(v: unknown): LocalNote | null {
  if (!isRecord(v)) return null;
  if (typeof v.id !== 'string' || typeof v.content !== 'string' || !isNumber(v.createdAt)) return null;
  const createdAt = v.createdAt;
  return {
    id: v.id,
    content: v.content,
    createdAt,
    clientCreatedAt: isNumber(v.clientCreatedAt) ? v.clientCreatedAt : createdAt,
    updatedAt: isNumber(v.updatedAt) ? v.updatedAt : createdAt,
    pinned: v.pinned === true,
    deletedAt: isNumber(v.deletedAt) ? v.deletedAt : null,
    conflictOf: typeof v.conflictOf === 'string' ? v.conflictOf : null,
    attachmentIds: Array.isArray(v.attachmentIds) ? v.attachmentIds.filter((x): x is string => typeof x === 'string') : [],
    ...(isNumber(v.unlockAt) ? { unlockAt: v.unlockAt } : {}),
    serverRev: isNumber(v.serverRev) && v.serverRev >= 0 ? Math.trunc(v.serverRev) : 0,
    dirty: v.dirty === true,
    localEditSeq: isNumber(v.localEditSeq) && v.localEditSeq >= 0 ? Math.trunc(v.localEditSeq) : 0,
    neverSynced: v.neverSynced === true,
  };
}

/** 接受旧 JSON 备份、新 notes.json 与 localStorage 快照；格式不合法抛出中文错误 */
export function parseBackupJson(json: string): StoreSnapshot {
  let parsed: unknown;
  try {
    // 某些编辑器/工具导出的 UTF-8 文件带 BOM，JSON.parse 不接受
    parsed = JSON.parse(json.charCodeAt(0) === 0xfeff ? json.slice(1) : json);
  } catch {
    throw new Error('不是有效的 note 备份文件');
  }
  if (!isRecord(parsed)) throw new Error('不是有效的 note 备份文件');
  const rawNotes = parsed.notes;
  let notes: Record<string, LocalNote>;
  if (Array.isArray(rawNotes)) {
    notes = {};
    for (const item of rawNotes) {
      const normalized = normalizeNote(item);
      if (!normalized) throw new Error('不是有效的 note 备份文件');
      notes[normalized.id] = normalized;
    }
  } else if (isRecord(rawNotes)) {
    notes = {};
    for (const [id, item] of Object.entries(rawNotes)) {
      const normalized = normalizeNote(item);
      if (!normalized) throw new Error('不是有效的 note 备份文件');
      notes[id] = normalized;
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
