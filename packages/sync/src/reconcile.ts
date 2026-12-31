/**
 * 重置对账（ADR-0066）：pull reset / minCursor 推进时不再清空本地数据。
 * 快照完整落地后再调用这里，只删除「干净且云端已不存在」的副本；
 * dirty / 待发 / 从未上传的内容一律保留，交给后续 push 走合并或冲突副本，不静默丢内容。
 */
import {
  DOCS_SNAPSHOT_CURSOR,
  DOCS_SNAPSHOT_DOCS_AFTER,
  DOCS_SNAPSHOT_DONE,
  DOCS_SNAPSHOT_KB_AFTER,
  type DocsStore,
} from './docs-store.ts';
import { applyKbDeleted, type DocsSyncContext } from './docs-sync.ts';
import type { NoteStore } from './store.ts';

export interface SeenDocsSnapshot {
  kbIds: ReadonlySet<string>;
  docIds: ReadonlySet<string>;
}

/** 重置分支只清文档快照进度，不动本地数据：文档快照重拉后再按对账规则清理 */
export function resetDocsSnapshotProgress(docs: DocsStore): void {
  for (const key of [DOCS_SNAPSHOT_DONE, DOCS_SNAPSHOT_CURSOR, DOCS_SNAPSHOT_KB_AFTER, DOCS_SNAPSHOT_DOCS_AFTER]) {
    docs.putLocalMeta(key, '');
  }
}

/** 快照完整成功后的笔记对账：删云端已不存在的干净副本；保留未同步改动与待发队列 */
export function reconcileNotes(store: NoteStore, seenNoteIds: ReadonlySet<string>): number {
  let removed = 0;
  for (const note of store.listNotes()) {
    if (seenNoteIds.has(note.id) || note.dirty || note.neverSynced) continue;
    if (store.getPending(note.id)) continue;
    store.deleteNote(note.id);
    removed += 1;
  }
  for (const pending of store.listPending()) {
    // 待发删除对应的卡片在云端已不存在：无需再推送
    if (pending.kind === 'delete' && !seenNoteIds.has(pending.noteId)) {
      store.deletePending(pending.noteId);
      removed += 1;
    }
  }
  return removed;
}

/** 快照完整成功后的文档域对账：远端已删的知识库走 applyKbDeleted（dirty 文档转存恢复库），其余干净副本删除 */
export function reconcileDocs(ctx: DocsSyncContext, seen: SeenDocsSnapshot): number {
  const docs = ctx.docs;
  let removed = 0;
  for (const kb of docs.listKbs()) {
    if (seen.kbIds.has(kb.id) || kb.dirty || kb.neverSynced) continue;
    removed += applyKbDeleted(ctx, kb.id);
  }
  for (const doc of docs.listDocs()) {
    if (seen.docIds.has(doc.id) || doc.dirty || doc.neverSynced) continue;
    if (docs.getDocPending(doc.id)) continue;
    docs.deleteDoc(doc.id);
    removed += 1;
  }
  return removed;
}
