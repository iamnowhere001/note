/**
 * 统一出站批次（M60-02 / ADR-0036）：delete 待发、dirty 卡片、设置都封成同一种 OutboxItem。
 * 选批顺序沿用 v3 语义：delete 待发 → dirty 卡片 → setting；有 setting 待发时为它保留 1 个槽位。
 * 回执应用由每个条目自带的 apply 闭包完成，SyncEngine 主循环不再按 mutation.type 分叉。
 */
import type { MutationInput, PushResult } from '@note/core';
import { applyNoteResult, applySettingResult, type ApplyContext, type PushOutcome } from './apply.ts';
import {
  ensurePending,
  toNoteMutation,
  type LocalNote,
  type LocalSetting,
  type NoteStore,
  type PendingMutation,
} from './store.ts';

export interface OutboxItem {
  mutation: MutationInput;
  /** 应用这条 mutation 的 push 回执（闭包捕获对应的 pending / setting） */
  apply(ctx: ApplyContext, r: PushResult): PushOutcome;
}

export interface OutboxState {
  store: NoteStore;
  /** invalid 屏蔽中的卡片，跳过直到再次编辑 */
  blocked: ReadonlySet<string>;
}

type PendingSetting = NonNullable<LocalSetting['pending']>;

function pendingItem(pending: PendingMutation): OutboxItem {
  // applyNoteResult 内部再按 pending.kind 分派 put / delete
  return { mutation: toNoteMutation(pending), apply: (ctx, r) => applyNoteResult(ctx, pending, r) };
}

function settingItem(setting: LocalSetting, pending: PendingSetting): OutboxItem {
  return {
    mutation: {
      mutationId: pending.mutationId,
      type: 'setting.put',
      noteId: 'settings',
      baseRev: pending.baseRev,
      editSeq: pending.editSeq,
      payload: { value: setting.value },
    },
    apply: (ctx, r) => applySettingResult(ctx, r, pending.mutationId),
  };
}

function deletePendings(state: OutboxState): PendingMutation[] {
  return state.store.listPending().filter((p) => p.kind === 'delete' && !state.blocked.has(p.noteId));
}

function dirtyNotes(state: OutboxState): LocalNote[] {
  // 附件是否就绪不再在这里前置判断：服务端对缺失附件回 missing（ADR-0037）
  return state.store.listDirtyNotes().filter((n) => !state.blocked.has(n.id));
}

/** 选出下一批出站（≤ limit）：delete 待发 → dirty 卡片 → setting */
export function selectOutbox(state: OutboxState, now: number, newId: () => string, limit: number): OutboxItem[] {
  const takeDeletes = deletePendings(state).slice(0, limit);
  const setting = state.store.getSetting();
  const settingDirty = setting !== null && setting.dirty;
  const remaining = Math.max(0, limit - takeDeletes.length - (settingDirty ? 1 : 0));
  const takeNotes = dirtyNotes(state).slice(0, remaining);
  const items: OutboxItem[] = [
    ...takeDeletes.map((p) => pendingItem(p)),
    ...takeNotes.map((n) => pendingItem(ensurePending(state.store, n, now, newId))),
  ];
  if (setting && settingDirty && items.length < limit) {
    // 待发复用条件：编辑序号与 baseRev 都没变，重试必须沿用同一个 mutationId
    const reused =
      setting.pending && setting.pending.editSeq === setting.localEditSeq && setting.pending.baseRev === setting.serverRev
        ? setting.pending
        : null;
    const pending: PendingSetting =
      reused ?? { mutationId: newId(), baseRev: setting.serverRev, editSeq: setting.localEditSeq };
    state.store.putSetting({ ...setting, pending });
    items.push(settingItem(setting, pending));
  }
  return items;
}

/** 是否还有未送达的本地改动（与 selectOutbox 使用同一组筛选口径） */
export function hasOutgoing(state: OutboxState): boolean {
  if (deletePendings(state).length > 0) return true;
  if (state.store.getSetting()?.dirty) return true;
  return dirtyNotes(state).length > 0;
}