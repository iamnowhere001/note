/**
 * Web 端本地存储：localStorage 持久化的 NoteStore（M0 过渡实现；M1 换 sqlite-wasm + OPFS，
 * 接口 NoteStore 不变，UI 与同步引擎无感知）。
 * 数据 shape 与 @note/sync 的 NoteStore 完全一致：notes / pending / setting / meta。
 */
import { DEFAULT_META, type LocalNote, type LocalSetting, type NoteStore, type PendingMutation, type SyncMeta } from '@note/sync';

interface Snapshot {
  v: 1;
  notes: Record<string, LocalNote>;
  pending: Record<string, PendingMutation>;
  setting: LocalSetting | null;
  meta: SyncMeta;
}

function emptySnapshot(): Snapshot {
  return { v: 1, notes: {}, pending: {}, setting: null, meta: { ...DEFAULT_META } };
}

function storageOrNull(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

export class LocalStorageNoteStore implements NoteStore {
  private state: Snapshot;
  private readonly key: string;
  private readonly storage: Storage | null;

  constructor(namespace = 'note.local.v1') {
    this.key = namespace;
    this.storage = storageOrNull();
    this.state = this.load();
  }

  private load(): Snapshot {
    try {
      const raw = this.storage?.getItem(this.key);
      if (!raw) return emptySnapshot();
      const parsed = JSON.parse(raw) as Partial<Snapshot>;
      if (parsed.v !== 1) return emptySnapshot();
      return {
        v: 1,
        notes: parsed.notes ?? {},
        pending: parsed.pending ?? {},
        setting: parsed.setting ?? null,
        meta: { ...DEFAULT_META, ...(parsed.meta ?? {}) },
      };
    } catch {
      return emptySnapshot();
    }
  }

  private save(): void {
    try {
      this.storage?.setItem(this.key, JSON.stringify(this.state));
    } catch {
      // 配额不足等错误由 UI 层通过 exportAll / 提示处理，不让单次写入中断交互
    }
  }

  getNote(id: string): LocalNote | null {
    const n = this.state.notes[id];
    return n ? structuredClone(n) : null;
  }
  listNotes(): LocalNote[] {
    return Object.values(this.state.notes).map((n) => structuredClone(n));
  }
  putNote(note: LocalNote): void {
    this.state.notes[note.id] = structuredClone(note);
    this.save();
  }
  deleteNote(id: string): void {
    delete this.state.notes[id];
    this.save();
  }
  listDirtyNotes(): LocalNote[] {
    return Object.values(this.state.notes)
      .filter((n) => n.dirty)
      .sort((a, b) => a.localEditSeq - b.localEditSeq || a.updatedAt - b.updatedAt)
      .map((n) => structuredClone(n));
  }
  getPending(noteId: string): PendingMutation | null {
    const p = this.state.pending[noteId];
    return p ? structuredClone(p) : null;
  }
  putPending(p: PendingMutation): void {
    this.state.pending[p.noteId] = structuredClone(p);
    this.save();
  }
  deletePending(noteId: string): void {
    delete this.state.pending[noteId];
    this.save();
  }
  listPending(): PendingMutation[] {
    return Object.values(this.state.pending).map((p) => structuredClone(p));
  }
  getSetting(): LocalSetting | null {
    return this.state.setting ? structuredClone(this.state.setting) : null;
  }
  putSetting(s: LocalSetting): void {
    this.state.setting = structuredClone(s);
    this.save();
  }
  getMeta(): SyncMeta {
    return { ...this.state.meta };
  }
  putMeta(meta: SyncMeta): void {
    this.state.meta = { ...meta };
    this.save();
  }

  /** 清空本地缓存（不删云端）；重拉前游标归零、保留服务器地址设置 */
  clearAll(): void {
    this.state = emptySnapshot();
    this.save();
  }

  /** 导出全部本地数据（JSON 字符串） */
  exportAll(): string {
    return JSON.stringify({ exportedAt: new Date().toISOString(), app: 'note', version: 1, ...this.state }, null, 2);
  }

  /** 导入备份（覆盖本地当前数据） */
  importAll(json: string): { notes: number } {
    const parsed = JSON.parse(json) as Partial<Snapshot>;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.notes !== 'object' || parsed.notes === null) {
      throw new Error('不是有效的 note 备份文件');
    }
    this.state = {
      v: 1,
      notes: parsed.notes,
      pending: parsed.pending ?? {},
      setting: parsed.setting ?? null,
      meta: { ...DEFAULT_META, ...(parsed.meta ?? {}) },
    };
    this.save();
    return { notes: Object.keys(this.state.notes).length };
  }
}
