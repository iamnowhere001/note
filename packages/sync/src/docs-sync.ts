/**
 * 同步引擎的文档域分支（M66-02 / ADR-0050 §6.2–6.3）：
 * - 一次性文档快照：local_meta.docs_snapshot_done 缺失时按 kbAfter/docsAfter 分页拉取（中断续跑，持久化首值 snapshotCursor）
 * - pull：kb/doc 快照 upsert（本地 dirty/有删除待发不覆盖）；op=delete 物理删除广播；
 *   kb.delete 广播清掉该库 clean 文档，仍有 dirty 文档时挂到本机新建的「已恢复的文档」知识库重推
 */
import { MAX_PULL_LIMIT, type DocSnapshot, type KbSnapshot, type PullChange, type SnapshotResponse, type SyncEntityType } from '@note/core';
import type { SyncNotice } from './apply.ts';
import {
  DOCS_SNAPSHOT_CURSOR,
  DOCS_SNAPSHOT_DOCS_AFTER,
  DOCS_SNAPSHOT_DONE,
  DOCS_SNAPSHOT_KB_AFTER,
  RECOVERED_KB_TITLE,
  docFromSnapshot,
  kbFromSnapshot,
  type DocsStore,
  type LocalKb,
} from './docs-store.ts';
import { AuthError, ProtocolError } from './errors.ts';
import type { NoteStore } from './store.ts';

export interface SnapshotRequestOptions {
  entities?: readonly SyncEntityType[];
  kbAfter?: string | null;
  docsAfter?: string | null;
}

export interface DocsSnapshotTransport {
  snapshot(
    after: string | null,
    limit: number,
    opts?: SnapshotRequestOptions,
  ): Promise<{ status: number; body: SnapshotResponse | { error: string; message: string } }>;
}

export interface DocsSyncContext {
  store: NoteStore;
  docs: DocsStore;
  now: () => number;
  newId: () => string;
  notify: (notice: SyncNotice) => void;
  block: (id: string) => void;
  unblock: (id: string) => void;
}

export function applyKbSnapshot(docs: DocsStore, snap: KbSnapshot): number {
  const local = docs.getKb(snap.id);
  if (local && local.dirty) return 0;
  if (local && local.serverRev >= snap.rev) return 0;
  docs.putKb(kbFromSnapshot(snap));
  return 1;
}

export function applyDocSnapshot(docs: DocsStore, snap: DocSnapshot): number {
  const local = docs.getDoc(snap.id);
  // 本地待发的彻底删除尚未送达：不因旧快照把文档复活
  if (docs.getDocPending(snap.id)?.kind === 'delete') return 0;
  if (local && local.dirty) return 0;
  if (local && local.serverRev >= snap.rev) return 0;
  docs.putDoc(docFromSnapshot(snap));
  return 1;
}

/** 其他设备物理删除（op=delete）：本地干净副本直接删；本地 dirty 保留，推送时走 gone/冲突副本 */
export function applyDocDeleted(docs: DocsStore, id: string): number {
  const local = docs.getDoc(id);
  const pending = docs.getDocPending(id);
  if (!local) {
    if (pending?.kind === 'delete') {
      docs.deleteDocPending(id);
      return 1;
    }
    return 0;
  }
  if (local.dirty) return 0;
  docs.deleteDoc(id);
  if (pending?.kind === 'delete') docs.deleteDocPending(id);
  return 1;
}

/** kb.delete 广播：clean 文档清除；有 dirty 文档则保留并挂到本机新建的「已恢复的文档」知识库重推 */
export function applyKbDeleted(ctx: DocsSyncContext, kbId: string): number {
  const docs = ctx.docs;
  const localKb = docs.getKb(kbId);
  const inKb = docs.listDocs().filter((d) => d.kbId === kbId);
  const dirty = inKb.filter((d) => d.dirty);
  let count = 0;
  for (const d of inKb) {
    if (d.dirty) continue;
    docs.deleteDoc(d.id);
    docs.deleteDocPending(d.id);
    count += 1;
  }
  if (dirty.length > 0) {
    const now = ctx.now();
    const newKb: LocalKb = {
      id: ctx.newId(),
      title: RECOVERED_KB_TITLE,
      description: '',
      icon: null,
      sortOrder: 0,
      pinned: false,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      serverRev: 0,
      dirty: true,
      localEditSeq: 1,
      neverSynced: true,
    };
    docs.putKb(newKb);
    for (const d of dirty) {
      // 远端文档已随库物理删除、原 id 的历史 change 仍在：换新 UUID 按新文档重推（baseRev=0），避免 rev1 upsert 撞 changes 唯一约束
      const movedId = ctx.newId();
      docs.deleteDoc(d.id);
      docs.deleteDocPending(d.id);
      docs.putDoc({ ...d, id: movedId, kbId: newKb.id, parentId: null, serverRev: 0, neverSynced: true, dirty: true });
      ctx.unblock(movedId);
      count += 1;
    }
    ctx.notify({ type: 'docsRecovered', kbId: newKb.id });
  }
  if (localKb) {
    docs.deleteKb(kbId);
    docs.deleteDocPending(kbId);
    count += 1;
  }
  return count;
}

/** pull 中的 kb/doc 变更分派（缺失快照时只处理 op=delete；其余返回 0） */
export function applyDocsChange(ctx: DocsSyncContext, change: PullChange): number {
  if (change.entityType === 'doc') {
    if (change.op === 'delete' && !change.doc) return applyDocDeleted(ctx.docs, change.entityId);
    if (change.doc) return applyDocSnapshot(ctx.docs, change.doc);
    return 0;
  }
  if (change.entityType === 'kb') {
    if (change.op === 'delete' && !change.kb) return applyKbDeleted(ctx, change.entityId);
    if (change.kb) return applyKbSnapshot(ctx.docs, change.kb);
  }
  return 0;
}

export interface DocsSnapshotOutcome {
  pulled: number;
  /** 快照完整成功时包含的远端知识库 / 文档 id（供重置后对账，ADR-0066） */
  kbIds: Set<string>;
  docIds: Set<string>;
}

/** 一次性文档快照：分页持久化 kb/docs 游标与首值 snapshotCursor，全部页完成后写 docs_snapshot_done='1' */
export async function runDocsSnapshot(
  ctx: DocsSyncContext,
  transport: DocsSnapshotTransport,
  onPage?: (pulled: number) => void,
): Promise<DocsSnapshotOutcome | 'retry'> {
  const docs = ctx.docs;
  let kbAfter = docs.getLocalMeta(DOCS_SNAPSHOT_KB_AFTER) || null;
  let docsAfter = docs.getLocalMeta(DOCS_SNAPSHOT_DOCS_AFTER) || null;
  let pulled = 0;
  const kbIds = new Set<string>();
  const docIds = new Set<string>();
  for (let round = 0; round < 500; round += 1) {
    let res: { status: number; body: SnapshotResponse | { error: string; message: string } };
    try {
      res = await transport.snapshot(null, MAX_PULL_LIMIT, { entities: ['kb', 'doc'], kbAfter, docsAfter });
    } catch {
      return 'retry';
    }
    if (res.status === 401) throw new AuthError();
    if (res.status === 426) throw new ProtocolError();
    if (res.status !== 200) return 'retry';
    const body = res.body as SnapshotResponse;
    for (const kb of body.knowledgeBases ?? []) {
      kbIds.add(kb.id);
      pulled += applyKbSnapshot(docs, kb);
    }
    for (const d of body.docs ?? []) {
      docIds.add(d.id);
      pulled += applyDocSnapshot(docs, d);
    }
    onPage?.(pulled);
    const saved = docs.getLocalMeta(DOCS_SNAPSHOT_CURSOR);
    if (saved === null || saved === '') docs.putLocalMeta(DOCS_SNAPSHOT_CURSOR, String(body.snapshotCursor));
    const hasKb = body.hasMoreKb === true && !!body.kbNextAfter;
    const hasDocs = body.hasMoreDocs === true && !!body.docsNextAfter;
    kbAfter = hasKb ? body.kbNextAfter! : null;
    docsAfter = hasDocs ? body.docsNextAfter! : null;
    docs.putLocalMeta(DOCS_SNAPSHOT_KB_AFTER, kbAfter ?? '');
    docs.putLocalMeta(DOCS_SNAPSHOT_DOCS_AFTER, docsAfter ?? '');
    if (!hasKb && !hasDocs) {
      docs.putLocalMeta(DOCS_SNAPSHOT_DONE, '1');
      return { pulled, kbIds, docIds };
    }
  }
  return 'retry';
}