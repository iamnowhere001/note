/**
 * 统一出站批次（M60-02 / ADR-0036；文档域 M66-02 / ADR-0050）：
 * 选批顺序：note.delete → doc.delete → kb.delete（栅栏）→ dirty 知识库 → dirty 文档
 *   （按 updated_at 升序、重量预算 ≤200k、大文档单独成批不拼卡片/设置）→ dirty 卡片 → setting；
 * 有 setting 待发时为它保留 1 个槽位；回执应用由每个条目自带的 apply 闭包完成。
 */
import { DOC_LIMITS, type MutationInput, type PushResult } from '@note/core';
import { applyNoteResult, applySettingResult, type ApplyContext, type PushOutcome } from './apply.ts';
import type { DocsStore, LocalDoc, LocalKb } from './docs-store.ts';
import { dirtyDocItem, dirtyKbItem, docPendingItem, docWeight, isLargeDoc } from './outbox-docs.ts';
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
  /** 文档域存储；未接入文档时行为与既有卡片/设置完全一致 */
  docsStore?: DocsStore;
  /** invalid 屏蔽中的实体，跳过直到再次编辑 */
  blocked: ReadonlySet<string>;
}

/** 未送达的本地改动条数：dirty 卡片/文档/知识库 + 待发彻底删除 + 未同步设置（remainingDirty 与进度的统一口径） */
export function pendingCount(store: NoteStore, docsStore?: DocsStore): number {
  const docs = docsStore
    ? docsStore.listDirtyKbs().length +
      docsStore.listDirtyDocs().length +
      docsStore.listDocPending().filter((p) => p.kind === 'delete').length
    : 0;
  return (
    store.listDirtyNotes().length +
    store.listPending().filter((p) => p.kind === 'delete').length +
    (store.getSetting()?.dirty ? 1 : 0) +
    docs
  );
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

function byUpdatedAt<T extends { updatedAt: number; id: string }>(a: T, b: T): number {
  return a.updatedAt - b.updatedAt || a.id.localeCompare(b.id);
}

/** 选出下一批出站（≤ limit）：删除 → dirty kb → dirty docs（重量预算/大文档单批）→ dirty 卡片 → setting */
export function selectOutbox(state: OutboxState, now: number, newId: () => string, limit: number): OutboxItem[] {
  const docs = state.docsStore;
  const items: OutboxItem[] = [];

  // 1) 删除待发：note.delete → doc.delete → kb.delete（kb.delete 作为全部子文档删除后的栅栏）
  for (const p of deletePendings(state).slice(0, limit)) items.push(pendingItem(p));
  if (docs && items.length < limit) {
    const pend = docs.listDocPending();
    const docDeletes = pend.filter((p) => p.entityType === 'doc' && p.kind === 'delete' && !state.blocked.has(p.entityId));
    const kbDeletes = pend.filter((p) => p.entityType === 'kb' && p.kind === 'delete' && !state.blocked.has(p.entityId));
    for (const p of [...docDeletes, ...kbDeletes]) {
      if (items.length >= limit) break;
      items.push(docPendingItem(p));
    }
  }

  const setting = state.store.getSetting();
  const settingDirty = setting !== null && setting.dirty;

  // 2) 文档域 dirty：大文档单独成批（不加减卡/设置）；常规文档按重量预算凑批
  if (docs && items.length < limit) {
    const dirtyDocs = docs.listDirtyDocs().filter((d) => !state.blocked.has(d.id)).sort(byUpdatedAt);
    if (dirtyDocs.length > 0 && isLargeDoc(dirtyDocs[0]!)) {
      return [...items, dirtyDocItem(docs, dirtyDocs[0]!, now, newId)];
    }
    for (const kb of docs.listDirtyKbs().filter((k) => !state.blocked.has(k.id)).sort(byUpdatedAt)) {
      if (items.length >= limit) break;
      items.push(dirtyKbItem(docs, kb, now, newId));
    }
    const reserve = settingDirty ? 1 : 0;
    let weight = 0;
    for (const d of dirtyDocs) {
      if (items.length >= limit - reserve) break;
      const w = docWeight(d);
      if (weight > 0 && weight + w > DOC_LIMITS.pushTextWeight) break;
      items.push(dirtyDocItem(docs, d, now, newId));
      weight += w;
    }
  }

  // 3) dirty 卡片（setting 待发时仍预留 1 槽）
  const remaining = Math.max(0, limit - items.length - (settingDirty ? 1 : 0));
  for (const n of dirtyNotes(state).slice(0, remaining)) {
    items.push(pendingItem(ensurePending(state.store, n, now, newId)));
  }

  // 4) setting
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
  const docs = state.docsStore;
  if (docs) {
    if (docs.listDocPending().some((p) => p.kind === 'delete' && !state.blocked.has(p.entityId))) return true;
    if (docs.listDirtyKbs().some((k) => !state.blocked.has(k.id))) return true;
    if (docs.listDirtyDocs().some((d) => !state.blocked.has(d.id))) return true;
  }
  if (state.store.getSetting()?.dirty) return true;
  return dirtyNotes(state).length > 0;
}

export type { LocalDoc, LocalKb };
