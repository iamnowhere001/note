/** 本地快照导入与 localStorage → SQLite 一次性迁移。 */
import { DEFAULT_META, type LocalNote, type LocalSetting, type PendingMutation, type SyncMeta } from '@note/sync';
import type { LocalDb } from './local-db.ts';

export interface LocalSnapshot {
  v?: number;
  notes: Record<string, LocalNote>;
  pending?: Record<string, PendingMutation>;
  setting?: LocalSetting | null;
  meta?: Partial<SyncMeta>;
}

/** 用快照覆盖本地库（保留 localStorage 备份由调用方负责） */
export function importLocalSnapshot(db: LocalDb, snapshot: LocalSnapshot): { notes: number } {
  const notes = Object.values(snapshot.notes ?? {});
  db.transaction(() => {
    db.clearAll();
    for (const note of notes) db.putNote(note);
    for (const p of Object.values(snapshot.pending ?? {})) db.putPending(p);
    if (snapshot.setting) db.putSetting(snapshot.setting);
    if (snapshot.meta) db.putMeta({ ...DEFAULT_META, ...snapshot.meta });
  });
  return { notes: notes.length };
}

export function parseLocalSnapshot(raw: string): LocalSnapshot | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const obj = parsed as Partial<LocalSnapshot>;
    if (!obj.notes || typeof obj.notes !== 'object' || Array.isArray(obj.notes)) return null;
    return {
      v: 1,
      notes: obj.notes,
      pending: obj.pending ?? {},
      setting: obj.setting ?? null,
      meta: obj.meta ?? {},
    };
  } catch {
    return null;
  }
}

/** 仅当 SQLite 为空且 localStorage 有快照时导入一次；不删除原始 localStorage（作为备份保留）。 */
export function migrateFromLocalStorageRaw(raw: string | null, db: LocalDb): { migrated: boolean; notes: number } {
  if (!raw) return { migrated: false, notes: 0 };
  if (db.listNotes().length > 0) return { migrated: false, notes: 0 };
  const snapshot = parseLocalSnapshot(raw);
  if (!snapshot) return { migrated: false, notes: 0 };
  const res = importLocalSnapshot(db, snapshot);
  return { migrated: true, notes: res.notes };
}
