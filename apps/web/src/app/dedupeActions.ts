/** 设置 · 笔记去重的本地写操作：扫描 → 把重复卡片移入回收站 → 撤销恢复（先写本地库，同步由调用方后台追） */
import type { SyncEngine } from '@note/sync';
import {
  planDedupe,
  summarizeDedupe,
  type DedupeKeeperPatch,
  type DedupeUndo,
  type DuplicateCleanupResult,
  type DuplicateScanResult,
  type DuplicateUndoResult,
} from '../domain/notes/dedupe.ts';
import type { WebNoteStore } from '../store/web-store.ts';

function sameIds(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

/** 只扫描不写库：返回重复组数、待清理张数与前几组预览 */
export function scanDuplicateNotes(store: WebNoteStore): DuplicateScanResult {
  return summarizeDedupe(planDedupe(store.listNotes()));
}

/** 每组保留一张（同步合并置顶与附件），其余移入回收站；返回可用于撤销的明细 */
export function cleanupDuplicateNotes(
  store: WebNoteStore,
  engine: SyncEngine,
  now = Date.now(),
): DuplicateCleanupResult {
  const plan = planDedupe(store.listNotes());
  if (plan.groupCount === 0) return { ok: true, groups: 0, removed: 0, undo: null };

  const duplicateIds: string[] = [];
  const keeperPatches: DedupeKeeperPatch[] = [];
  let groups = 0;
  let failed = false;

  for (const group of plan.groups) {
    const keeper = store.getNote(group.keeperId);
    if (!keeper || keeper.deletedAt !== null) {
      failed = true;
      continue;
    }
    const patch: { pinned?: boolean; attachmentIds?: string[] } = {};
    const before: DedupeKeeperPatch['before'] = {};
    const after: DedupeKeeperPatch['after'] = {};
    if (group.pinned !== keeper.pinned) {
      patch.pinned = group.pinned;
      before.pinned = keeper.pinned;
      after.pinned = group.pinned;
    }
    if (!sameIds(group.attachmentIds, keeper.attachmentIds)) {
      patch.attachmentIds = [...group.attachmentIds];
      before.attachmentIds = [...keeper.attachmentIds];
      after.attachmentIds = [...group.attachmentIds];
    }
    if (patch.pinned !== undefined || patch.attachmentIds !== undefined) {
      try {
        engine.editNote(keeper.id, patch);
        keeperPatches.push({ id: keeper.id, before, after });
      } catch {
        // 保留卡片合并失败时整组跳过，避免在附件尚未并入前先移走副本
        failed = true;
        continue;
      }
    }
    let groupRemoved = 0;
    for (const id of group.duplicateIds) {
      const duplicate = store.getNote(id);
      if (!duplicate || duplicate.deletedAt !== null) continue;
      try {
        engine.editNote(id, { deletedAt: now });
        duplicateIds.push(id);
        groupRemoved += 1;
      } catch {
        failed = true;
      }
    }
    if (groupRemoved > 0) groups += 1;
  }

  const undo: DedupeUndo | null =
    duplicateIds.length > 0 || keeperPatches.length > 0
      ? { deletedAt: now, duplicateIds, keeperPatches }
      : null;
  return { ok: !failed, groups, removed: duplicateIds.length, undo };
}

/** 撤销去重：恢复本次移入回收站的卡片；保留卡片的合并字段若未被再次改动则一并还原 */
export function undoDuplicateNotes(
  store: WebNoteStore,
  engine: SyncEngine,
  undo: DedupeUndo,
): DuplicateUndoResult {
  let restored = 0;
  let failed = false;
  for (const id of undo.duplicateIds) {
    const note = store.getNote(id);
    if (!note || note.deletedAt !== undo.deletedAt) continue;
    try {
      engine.editNote(id, { deletedAt: null });
      restored += 1;
    } catch {
      failed = true;
    }
  }
  for (const patch of undo.keeperPatches) {
    const note = store.getNote(patch.id);
    if (!note || note.deletedAt !== null) continue;
    const revert: { pinned?: boolean; attachmentIds?: string[] } = {};
    if (
      patch.after.pinned !== undefined &&
      patch.before.pinned !== undefined &&
      note.pinned === patch.after.pinned
    ) {
      revert.pinned = patch.before.pinned;
    }
    if (
      patch.after.attachmentIds !== undefined &&
      patch.before.attachmentIds !== undefined &&
      sameIds(note.attachmentIds, patch.after.attachmentIds)
    ) {
      revert.attachmentIds = [...patch.before.attachmentIds];
    }
    if (revert.pinned === undefined && revert.attachmentIds === undefined) continue;
    try {
      engine.editNote(note.id, revert);
    } catch {
      failed = true;
    }
  }
  return { ok: !failed, restored };
}
