/** 本地快照导入与 localStorage → SQLite 一次性迁移。 */
import { DEFAULT_META, type LocalNote, type LocalSetting, type PendingMutation, type SyncMeta } from '@note/sync';
import type { LocalDb } from './local-db.ts';
import { upsertNoteRowWithRowId } from './notes-repo.ts';
import { clearNoteDomainData, putMeta, putPending, putSetting } from './state-repo.ts';
import { reindexNote } from './tags-index.ts';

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
  const exec = db.exec;
  const knownTagNames = new Map<string, string>();
  db.transaction(() => {
    // 只清笔记域：文档域与文档待发/快照元数据原样保留（ADR-0061：旧备份无文档段不动本机文档）
    clearNoteDomainData(exec);
    // 批量导入共用外层事务：跳过逐条 SAVEPOINT/RELEASE 与孤儿标签全表扫描
    for (const note of notes) {
      const rowid = upsertNoteRowWithRowId(exec, note);
      if (rowid !== null) reindexNote(exec, rowid, note.id, note.content, true, knownTagNames);
    }
    for (const p of Object.values(snapshot.pending ?? {})) putPending(exec, p);
    if (snapshot.setting) putSetting(exec, snapshot.setting);
    if (snapshot.meta) putMeta(exec, { ...DEFAULT_META, ...snapshot.meta });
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
