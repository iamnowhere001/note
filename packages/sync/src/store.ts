/**
 * 同步引擎的存储端口（v3.0 §6.8）。
 * - 桌面端 / Web 端由 SQLite（rusqlite / sqlite-wasm）实现；测试用 InMemoryStore。
 * - 状态机三字段：serverRev（最近确认的服务端版本）、dirty（是否有未同步本地改动）、localEditSeq（本地编辑序号，单调递增）。
 * - 待发队列 pending mutation 持久化 mutationId：重试必须用同一个 mutationId，服务端才能幂等。
 */
import type { MutationInput, NoteSnapshot, SettingState } from '@note/core';

export interface NoteHistoryEntry {
  id: number;
  content: string;
  savedAt: number;
}

export interface LocalNote {
  id: string;
  content: string;
  createdAt: number;
  /** 首次在本地创建时的客户端时间，之后不再改 */
  clientCreatedAt: number;
  updatedAt: number;
  pinned: boolean;
  deletedAt: number | null;
  conflictOf: string | null;
  attachmentIds: string[];
  /** 时间胶囊解锁时间（毫秒时间戳）；null/缺省 = 普通卡片（M8-02） */
  unlockAt?: number | null;
  /** 本地已知的最新服务端版本；本地新建未上传为 0 */
  serverRev: number;
  dirty: boolean;
  localEditSeq: number;
  /** 本地创建 / 编辑后从未上传过 */
  neverSynced: boolean;
}

export interface PendingMutation {
  mutationId: string;
  noteId: string;
  baseRev: number;
  editSeq: number;
  payload: {
    content: string;
    createdAt: number;
    pinned: boolean;
    deletedAt: number | null;
    conflictOf: string | null;
    attachmentIds: string[];
    unlockAt?: number | null;
  };
  createdAt: number;
}

export interface LocalSetting {
  value: Record<string, unknown>;
  /** 已确认的服务端 rev */
  serverRev: number;
  dirty: boolean;
  localEditSeq: number;
  /** 待发 mutation（重试复用同一 mutationId） */
  pending: { mutationId: string; baseRev: number; editSeq: number } | null;
}

export interface SyncMeta {
  cursor: number;
  pushLimit: number;
  pullLimit: number;
  /** 连续成功次数：达到阈值后把限流恢复一档（§6.6 自适应减半） */
  pushStreak: number;
  pullStreak: number;
  lastSyncAt: number | null;
  lastMaintenanceAt: number | null;
  /** 上次成功上传每周逻辑备份的时间（v3.0 §7） */
  lastBackupAt: number | null;
}

export interface NoteStore {
  getNote(id: string): LocalNote | null;
  listNotes(): LocalNote[];
  putNote(note: LocalNote): void;
  deleteNote(id: string): void;
  listDirtyNotes(): LocalNote[];
  getPending(noteId: string): PendingMutation | null;
  putPending(p: PendingMutation): void;
  deletePending(noteId: string): void;
  listPending(): PendingMutation[];
  getSetting(): LocalSetting | null;
  putSetting(s: LocalSetting): void;
  getMeta(): SyncMeta;
  putMeta(meta: SyncMeta): void;
  /** 清空本地卡片/待发/设置（minCursor 触发全量重拉时使用）；可选，默认无实现 */
  resetLocalData?(): void;
  /** 内容改写前把旧版本记入本机历史（M6-07，设备本地，不参与同步）；可选 */
  recordHistory?(noteId: string, content: string, savedAt: number): void;
}

export const DEFAULT_META: SyncMeta = {
  cursor: 0,
  pushLimit: 3,
  pullLimit: 50,
  pushStreak: 0,
  pullStreak: 0,
  lastSyncAt: null,
  lastMaintenanceAt: null,
  lastBackupAt: null,
};

export class InMemoryStore implements NoteStore {
  notes = new Map<string, LocalNote>();
  pending = new Map<string, PendingMutation>();
  setting: LocalSetting | null = null;
  meta: SyncMeta = { ...DEFAULT_META };
  history = new Map<string, NoteHistoryEntry[]>();
  private nextHistoryId = 1;

  recordHistory(noteId: string, content: string, savedAt: number): void {
    const list = this.history.get(noteId) ?? [];
    list.unshift({ id: this.nextHistoryId++, content, savedAt });
    if (list.length > 30) list.length = 30;
    this.history.set(noteId, list);
  }

  listHistoryEntries(noteId: string): NoteHistoryEntry[] {
    return (this.history.get(noteId) ?? []).map((e) => ({ ...e }));
  }

  getNote(id: string): LocalNote | null {
    const n = this.notes.get(id);
    return n ? structuredClone(n) : null;
  }
  listNotes(): LocalNote[] {
    return [...this.notes.values()].map((n) => structuredClone(n));
  }
  putNote(note: LocalNote): void {
    this.notes.set(note.id, structuredClone(note));
  }
  deleteNote(id: string): void {
    this.notes.delete(id);
  }
  listDirtyNotes(): LocalNote[] {
    return [...this.notes.values()]
      .filter((n) => n.dirty)
      .sort((a, b) => a.localEditSeq - b.localEditSeq || (a.updatedAt - b.updatedAt))
      .map((n) => structuredClone(n));
  }
  getPending(noteId: string): PendingMutation | null {
    const p = this.pending.get(noteId);
    return p ? structuredClone(p) : null;
  }
  putPending(p: PendingMutation): void {
    this.pending.set(p.noteId, structuredClone(p));
  }
  deletePending(noteId: string): void {
    this.pending.delete(noteId);
  }
  listPending(): PendingMutation[] {
    return [...this.pending.values()].map((p) => structuredClone(p));
  }
  getSetting(): LocalSetting | null {
    return this.setting ? structuredClone(this.setting) : null;
  }
  putSetting(s: LocalSetting): void {
    this.setting = structuredClone(s);
  }
  getMeta(): SyncMeta {
    return { ...this.meta };
  }
  putMeta(meta: SyncMeta): void {
    this.meta = { ...meta };
  }
  resetLocalData(): void {
    this.notes.clear();
    this.pending.clear();
    this.setting = null;
  }
}

/** 服务端 note 快照（push 结果 / pull 变更）→ 本地干净状态 */
export function noteFromSnapshot(snapshot: NoteSnapshot): LocalNote {
  return {
    id: snapshot.id,
    content: snapshot.content,
    createdAt: snapshot.createdAt,
    clientCreatedAt: snapshot.clientCreatedAt ?? snapshot.createdAt,
    updatedAt: snapshot.updatedAt,
    pinned: snapshot.pinned,
    deletedAt: snapshot.deletedAt,
    conflictOf: snapshot.conflictOf ?? null,
    attachmentIds: [...(snapshot.attachmentIds ?? [])],
    unlockAt: snapshot.unlockAt ?? null,
    serverRev: snapshot.rev,
    dirty: false,
    localEditSeq: 0,
    neverSynced: false,
  };
}

/** 本地新建 / 编辑（不改变 serverRev；dirty 与 localEditSeq 前进） */
export function applyLocalEdit(
  note: LocalNote | null,
  patch: Partial<Pick<LocalNote, 'content' | 'pinned' | 'deletedAt' | 'attachmentIds'>>,
  now: number,
  newId: () => string,
): LocalNote {
  if (note === null) {
    return {
      id: newId(),
      content: patch.content ?? '',
      createdAt: now,
      clientCreatedAt: now,
      updatedAt: now,
      pinned: patch.pinned ?? false,
      deletedAt: patch.deletedAt ?? null,
      conflictOf: null,
      attachmentIds: patch.attachmentIds ?? [],
      unlockAt: null,
      serverRev: 0,
      dirty: true,
      localEditSeq: 1,
      neverSynced: true,
    };
  }
  const changed =
    (patch.content !== undefined && patch.content !== note.content) ||
    (patch.pinned !== undefined && patch.pinned !== note.pinned) ||
    (patch.deletedAt !== undefined && patch.deletedAt !== note.deletedAt) ||
    (patch.attachmentIds !== undefined && JSON.stringify(patch.attachmentIds) !== JSON.stringify(note.attachmentIds));
  if (!changed) return note;
  return {
    ...note,
    ...patch,
    updatedAt: now,
    dirty: true,
    localEditSeq: note.localEditSeq + 1,
  };
}

export function payloadOf(note: LocalNote) {
  return {
    content: note.content,
    createdAt: note.clientCreatedAt,
    pinned: note.pinned,
    deletedAt: note.deletedAt,
    conflictOf: note.conflictOf,
    attachmentIds: [...note.attachmentIds],
    unlockAt: note.unlockAt ?? null,
  };
}

/** 把本地 dirty 卡片封成待发 mutation；已有待发且 editSeq 未变则复用同一 mutationId */
export function ensurePending(store: NoteStore, note: LocalNote, now: number, newId: () => string): PendingMutation {
  const existing = store.getPending(note.id);
  if (existing && existing.editSeq === note.localEditSeq && existing.baseRev === note.serverRev) return existing;
  const p: PendingMutation = {
    mutationId: newId(),
    noteId: note.id,
    baseRev: note.serverRev,
    editSeq: note.localEditSeq,
    payload: payloadOf(note),
    createdAt: now,
  };
  store.putPending(p);
  return p;
}

export function toNoteMutation(p: PendingMutation): MutationInput {
  return {
    mutationId: p.mutationId,
    type: 'note.put',
    noteId: p.noteId,
    baseRev: p.baseRev,
    editSeq: p.editSeq,
    payload: p.payload,
  };
}

export function settingSnapshotOf(s: LocalSetting): SettingState {
  return { value: s.value, rev: s.serverRev };
}

