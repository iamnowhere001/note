/** 主线程 ↔ SQLite Worker 的消息协议（worker 持有 OPFS sahpool 数据库）。 */
import type { LocalNote, LocalSetting, NoteHistoryEntry, PendingMutation, SyncMeta } from '@note/sync';

export interface SnapshotData {
  notes: Record<string, LocalNote>;
  pending: Record<string, PendingMutation>;
  setting: LocalSetting | null;
  meta: SyncMeta;
}

export type StoreOp =
  | { type: 'putNote'; note: LocalNote }
  | { type: 'deleteNote'; id: string }
  | { type: 'putPending'; pending: PendingMutation }
  | { type: 'deletePending'; noteId: string }
  | { type: 'putSetting'; setting: LocalSetting }
  | { type: 'putMeta'; meta: SyncMeta }
  | { type: 'clearAll' }
  | { type: 'clearImageCache' }
  | { type: 'importSnapshot'; snapshot: SnapshotData }
  | { type: 'putHistory'; noteId: string; content: string; savedAt: number };

export interface SearchHitData {
  note: LocalNote;
  score: number;
}

/** 批量写入中单条操作的结果（与逐条 Worker 响应语义一致） */
export type StoreOpOutcome =
  | { ok: true; cleared?: number }
  | { ok: false; storageFull: boolean; message: string };

export type WorkerRequest =
  | { id: number; type: 'init'; capacityEntries: number; legacyRaw: string | null }
  | { id: number; type: 'op'; op: StoreOp }
  | { id: number; type: 'batch'; ops: StoreOp[] }
  | { id: number; type: 'search'; query: string }
  | { id: number; type: 'history'; noteId: string }
  | { id: number; type: 'addCapacity'; entries: number }
  | { id: number; type: 'close' };

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

export type WorkerRequestInput = DistributiveOmit<WorkerRequest, 'id'>;

export type WorkerResponse =
  | {
      id: number;
      ok: true;
      snapshot?: SnapshotData;
      migrated?: boolean;
      hits?: SearchHitData[];
      history?: NoteHistoryEntry[];
      capacity?: number;
      cleared?: number;
      results?: StoreOpOutcome[];
    }
  | { id: number; ok: false; storageFull: boolean; message: string };
