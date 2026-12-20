/**
 * 冲突裁决（纯函数，v3.0 §6.4）。所有分支都以「不静默丢内容」为先：
 * 合不干净就保留远端并另建正常状态的冲突副本；物理清理后的迟到写返回 gone + 冲突副本。
 */
import { clampCreatedAt, mergeAttachments, mergeUnlockAt, threeWayMerge } from '@note/core';

export interface NoteState {
  content: string;
  pinned: boolean;
  deletedAt: number | null;
  attachmentIds: string[];
  unlockAt: number | null;
}

export interface ExistingNote extends NoteState {
  id: string;
  rev: number;
  createdAt: number;
  clientCreatedAt: number;
  updatedAt: number;
  conflictOf: string | null;
}

export interface LocalNote {
  content: string;
  createdAt: number;
  pinned: boolean;
  deletedAt: number | null;
  attachmentIds: string[];
  unlockAt: number | null;
}

export interface AdjudicateInput {
  /** 远端当前行；物理清理/不存在为 null */
  remote: ExistingNote | null;
  /** note_revisions[baseRev]；取不到为 null */
  base: (NoteState & { rev: number }) | null;
  baseRev: number;
  local: LocalNote;
  now: number;
  /** 原卡片 ID（gone / 冲突副本的 conflict_of 用） */
  originalId: string;
  /** 服务端为冲突副本生成的 ID */
  copyId: string;
}

export interface CopyState extends NoteState {
  id: string;
  rev: 1;
  createdAt: number;
  clientCreatedAt: number;
  conflictOf: string;
}

export type Outcome =
  | { kind: 'duplicate' }
  | { kind: 'apply'; status: 'applied' | 'merged'; target: NoteState & { rev: number } }
  | {
      kind: 'conflict';
      status: 'conflict' | 'gone';
      /** 原卡片的新状态；null 表示原卡片保持原样（远端已删 / 已被清理） */
      target: (NoteState & { rev: number }) | null;
      copy: CopyState;
    };

export function stateOf(note: ExistingNote): NoteState {
  return {
    content: note.content,
    pinned: note.pinned,
    deletedAt: note.deletedAt,
    attachmentIds: note.attachmentIds,
    unlockAt: note.unlockAt,
  };
}

function sameIds(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

function sameState(a: NoteState, b: NoteState): boolean {
  return (
    a.content === b.content &&
    a.pinned === b.pinned &&
    a.deletedAt === b.deletedAt &&
    (a.unlockAt ?? null) === (b.unlockAt ?? null) &&
    sameIds(a.attachmentIds, b.attachmentIds)
  );
}

function makeCopy(local: LocalNote, copyId: string, originalId: string, now: number): CopyState {
  return {
    id: copyId,
    rev: 1,
    content: local.content,
    pinned: false,
    deletedAt: null,
    attachmentIds: local.attachmentIds,
    unlockAt: local.unlockAt,
    createdAt: clampCreatedAt(local.createdAt, now),
    clientCreatedAt: local.createdAt,
    conflictOf: originalId,
  };
}

export function adjudicate(input: AdjudicateInput): Outcome {
  const { remote, base, baseRev, local, now, copyId, originalId } = input;
  const localState: NoteState = {
    content: local.content,
    pinned: local.pinned,
    deletedAt: local.deletedAt,
    attachmentIds: local.attachmentIds,
    unlockAt: local.unlockAt,
  };
  const conflict = (target: (NoteState & { rev: number }) | null, status: 'conflict' | 'gone'): Outcome => ({
    kind: 'conflict',
    status,
    target,
    copy: makeCopy(local, copyId, originalId, now),
  });

  // 新卡片
  if (baseRev === 0) {
    if (remote === null) {
      return { kind: 'apply', status: 'applied', target: { ...localState, pinned: local.pinned, rev: 1 } };
    }
    const same =
      remote.content === local.content &&
      remote.pinned === local.pinned &&
      remote.deletedAt === null &&
      local.deletedAt === null &&
      (remote.unlockAt ?? null) === (local.unlockAt ?? null) &&
      sameIds(remote.attachmentIds, local.attachmentIds);
    if (same) return { kind: 'duplicate' };
    return conflict(null, 'conflict');
  }

  // 迟到写：原卡片已被物理清理
  if (remote === null) {
    return conflict(null, 'gone');
  }

  // 快进：远端就是 base
  if (remote.rev === baseRev) {
    return { kind: 'apply', status: 'applied', target: { ...localState, rev: baseRev + 1 } };
  }

  // 取不到 base 快照：不猜，保留远端 + 冲突副本
  if (base === null) {
    return conflict(null, 'conflict');
  }

  const remoteState = stateOf(remote);
  const remoteChanged = !sameState(remoteState, base);
  const localChanged = !sameState(localState, base);
  const localDeleted = local.deletedAt !== null;
  const remoteDeleted = remote.deletedAt !== null;

  // 远端已删除
  if (remoteDeleted && !localDeleted) {
    if (!localChanged) {
      // 本地没有实质改动：接受远端墓碑，rev 推进
      return { kind: 'apply', status: 'applied', target: { ...remoteState, rev: remote.rev + 1 } };
    }
    // 本地有修改：远端保持删除，本地内容进正常冲突副本
    return conflict(null, 'conflict');
  }

  // 本地删除
  if (localDeleted) {
    if (remoteDeleted) {
      return {
        kind: 'apply',
        status: 'merged',
        target: { ...remoteState, deletedAt: local.deletedAt ?? remote.deletedAt, rev: remote.rev + 1 },
      };
    }
    // 本地删除 + 远端可能更新：以远端最新正文与附件为准写墓碑，正文不退回旧版本
    const att = mergeAttachments(base.attachmentIds, remote.attachmentIds, local.attachmentIds);
    return {
      kind: 'apply',
      status: remoteChanged ? 'merged' : 'applied',
      target: {
        content: remote.content,
        attachmentIds: att.ok ? att.ids : remote.attachmentIds,
        pinned: remote.pinned,
        deletedAt: local.deletedAt,
        unlockAt: remote.unlockAt,
        rev: remote.rev + 1,
      },
    };
  }

  // 双方都未删除
  if (!localChanged) {
    return { kind: 'apply', status: 'applied', target: { ...remoteState, rev: remote.rev + 1 } };
  }
  if (!remoteChanged) {
    return { kind: 'apply', status: 'applied', target: { ...localState, rev: remote.rev + 1 } };
  }

  // 双方都有改动
  const att = mergeAttachments(base.attachmentIds, remote.attachmentIds, local.attachmentIds);
  const pinned = local.pinned !== base.pinned ? local.pinned : remote.pinned;
  const unlockAt = mergeUnlockAt(base.unlockAt ?? null, remote.unlockAt ?? null, local.unlockAt ?? null);

  if (local.content === remote.content || base.content === remote.content) {
    const content = local.content === remote.content ? remote.content : local.content;
    if (!att.ok) return conflict({ ...remoteState, rev: remote.rev + 1 }, 'conflict');
    return { kind: 'apply', status: 'merged', target: { content, pinned, deletedAt: null, attachmentIds: att.ids, unlockAt, rev: remote.rev + 1 } };
  }

  const merged = threeWayMerge(base.content, remote.content, local.content);
  if (!merged.ok || !att.ok) {
    // 合不干净：原卡片保留远端正文与远端附件（产生新 rev），本地完整内容进冲突副本
    return conflict({ ...remoteState, rev: remote.rev + 1 }, 'conflict');
  }
  return {
    kind: 'apply',
    status: 'merged',
    target: { content: merged.text, pinned, deletedAt: null, attachmentIds: att.ids, unlockAt, rev: remote.rev + 1 },
  };
}
