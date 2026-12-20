/** push 回执的本地应用规则（纯状态变换，v3.0 §6.8）：
 *  - applied / merged / duplicate：服务端快照落地；若 push 期间又有本地编辑（localEditSeq > pending.editSeq），保留本地字段并保持 dirty
 *  - conflict：原卡片干净落地到新 rev；冲突副本落地；本地更新的编辑转移到副本继续 dirty
 *  - gone：删除本地原卡片；冲突副本正常落地（本地更新的编辑转移到副本）
 *  - invalid：移出待发队列并屏蔽该卡片（直到再次编辑），本地内容不丢
 *  - retry：保留 pending（同一 mutationId）等待下轮
 */
import type { PushResult } from '@note/core';
import {
  noteFromSnapshot,
  type LocalSetting,
  type NoteStore,
  type PendingMutation,
} from './store.ts';

export type SyncNotice =
  | { type: 'gone'; noteId: string; copyId: string | null }
  | { type: 'conflict'; noteId: string; copyId: string | null }
  | { type: 'invalid'; noteId: string; reason: string }
  | { type: 'retry'; noteId: string | null; reason: string };

export interface ApplyContext {
  store: NoteStore;
  now: () => number;
  notify: (notice: SyncNotice) => void;
  /** invalid 的卡片在再次编辑前不重新进入待发队列 */
  block: (noteId: string) => void;
  /** 再次编辑卡片后解除 invalid 屏蔽 */
  unblock: (noteId: string) => void;
}

export function applyNoteResult(ctx: ApplyContext, pending: PendingMutation, r: PushResult): 'pushed' | 'conflict' | 'retry' | 'none' {
  const note = ctx.store.getNote(pending.noteId);
  if (!note) {
    ctx.store.deletePending(pending.noteId);
    return 'none';
  }
  const localNewer = note.localEditSeq > pending.editSeq;
  const localEdits = {
    content: note.content,
    pinned: note.pinned,
    deletedAt: note.deletedAt,
    attachmentIds: [...note.attachmentIds],
    unlockAt: note.unlockAt ?? null,
    updatedAt: note.updatedAt,
    localEditSeq: note.localEditSeq,
    dirty: true,
  };

  switch (r.status) {
    case 'applied':
    case 'merged':
    case 'duplicate': {
      const snap = r.note;
      if (snap && snap.id === note.id) {
        const clean = noteFromSnapshot(snap);
        if (localNewer) {
          ctx.store.putNote({ ...clean, ...localEdits, neverSynced: false });
        } else {
          ctx.store.putNote(clean);
        }
        ctx.store.deletePending(note.id);
        return r.status === 'duplicate' ? 'none' : 'pushed';
      }
      if (r.status === 'duplicate' && !snap) {
        // 幂等命中但服务端已无此卡片：保留 dirty，下一轮用原 baseRev 重新裁决（会走 gone）
        ctx.store.deletePending(note.id);
        return 'none';
      }
      // 理论不应出现：服务端说 applied 却没返回快照 → 保守重试
      return 'retry';
    }
    case 'conflict': {
      const snap = r.note;
      const copySnap = r.conflictCopy;
      let copyId: string | null = null;
      if (!localNewer) {
        if (snap && snap.id === note.id) ctx.store.putNote(noteFromSnapshot(snap));
        else if (!snap) {
          // 服务端未返回原卡片快照且本地无更新编辑：保留原卡片 dirty 以便重推
          return 'retry';
        }
      } else {
        // 等待响应期间本地又编辑过：原卡片保留更新后的本地编辑，只把 serverRev 推进到远端 rev
        ctx.store.putNote({
          ...note,
          serverRev: snap && snap.id === note.id ? snap.rev : note.serverRev,
          dirty: true,
          neverSynced: false,
        });
      }
      if (copySnap) {
        copyId = copySnap.id;
        // 冲突副本是服务端按已发出的 mutation payload 生成的版本，干净落地
        ctx.store.putNote(noteFromSnapshot(copySnap));
      } else if (localNewer) {
        ctx.store.putNote({ ...note, dirty: true });
      }
      ctx.store.deletePending(note.id);
      ctx.notify({ type: 'conflict', noteId: note.id, copyId });
      return 'conflict';
    }
    case 'gone': {
      const copySnap = r.conflictCopy;
      ctx.store.deleteNote(note.id);
      ctx.store.deletePending(note.id);
      let copyId: string | null = null;
      if (copySnap) {
        copyId = copySnap.id;
        const cleanCopy = noteFromSnapshot(copySnap);
        if (localNewer) {
          ctx.store.putNote({ ...cleanCopy, content: localEdits.content, pinned: localEdits.pinned, deletedAt: localEdits.deletedAt, attachmentIds: localEdits.attachmentIds, unlockAt: localEdits.unlockAt, updatedAt: localEdits.updatedAt, localEditSeq: localEdits.localEditSeq, dirty: true });
          ctx.unblock(cleanCopy.id);
        } else {
          ctx.store.putNote(cleanCopy);
        }
      }
      ctx.notify({ type: 'gone', noteId: note.id, copyId });
      return 'conflict';
    }
    case 'invalid': {
      ctx.store.deletePending(note.id);
      ctx.block(note.id);
      ctx.notify({ type: 'invalid', noteId: note.id, reason: r.reason ?? '数据不合法' });
      return 'none';
    }
    case 'retry':
    default: {
      // 保留 pending（同一 mutationId），下轮重试
      ctx.notify({ type: 'retry', noteId: note.id, reason: r.reason ?? '服务端要求重试' });
      return 'retry';
    }
  }
}

export function applySettingResult(ctx: ApplyContext, r: PushResult, mutationId: string): 'pushed' | 'retry' | 'none' {
  const s = ctx.store.getSetting();
  if (!s || !s.pending || s.pending.mutationId !== mutationId) return 'none';
  const localNewer = s.localEditSeq > s.pending.editSeq;
  const clearPending = (next: LocalSetting) => ctx.store.putSetting({ ...next, pending: null });
  switch (r.status) {
    case 'applied':
    case 'duplicate': {
      const server = r.setting;
      if (!server) return 'retry';
      if (localNewer) {
        clearPending({ ...s, serverRev: server.rev, dirty: true });
      } else {
        clearPending({ value: server.value, serverRev: server.rev, dirty: false, localEditSeq: s.localEditSeq, pending: null });
      }
      return r.status === 'applied' ? 'pushed' : 'none';
    }
    case 'conflict': {
      // 设置无合并语义：没有并发编辑时以服务端当前值为准；
      // 若 push 等待响应期间本地又有新编辑（localNewer），保留本地新值并继续 dirty，下轮以服务端 rev 重推
      const server = r.setting;
      if (localNewer) {
        clearPending({ ...s, serverRev: server ? server.rev : 0, dirty: true });
      } else if (server) {
        clearPending({ value: server.value, serverRev: server.rev, dirty: false, localEditSeq: s.localEditSeq, pending: null });
      } else {
        // 服务端已无设置（如数据被清空）：保留本地值并以 baseRev=0 重推，不能悄悄标记为已同步
        clearPending({ ...s, serverRev: 0, dirty: true });
      }
      return 'none';
    }
    case 'invalid':
      clearPending({ ...s, dirty: false });
      return 'none';
    case 'retry':
    default:
      ctx.notify({ type: 'retry', noteId: null, reason: r.reason ?? '设置同步重试' });
      return 'retry';
  }
}

