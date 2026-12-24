/**
 * 文档域 push 回执的本地应用规则（M66-02 / ADR-0050 §6.3）：
 * - doc.put：applied/merged/duplicate 落地快照；conflict 原文档取远端快照（本地更新则保留 dirty 并推进 serverRev）+
 *   conflictCopy 干净落地；gone 删本地原文档，副本有则落地（本地更新并入副本继续 dirty）；
 *   invalid 清待发、保持本地内容并屏蔽；missing/retry 同 note。
 * - doc.delete：applied/duplicate/gone 清本地与待发；conflict 用 r.doc 恢复本地并通知 restored；
 *   invalid 用 pending.payload 快照恢复本地（保留 pending 并屏蔽，升级/重启后自动重推）。
 * - kb.put / kb.delete：同 CAS；冲突以远端 kb 为准（响应期间本地又编辑则保留 dirty）；invalid 恢复并保留待发屏蔽。
 */
import type { DocPutPayload, DocSnapshot, KbPutPayload, PushResult } from '@note/core';
import type { ApplyContext, PushOutcome } from './apply.ts';
import {
  docFromPayload,
  docFromSnapshot,
  kbFromPayload,
  kbFromSnapshot,
  type DocPendingMutation,
  type DocsStore,
  type LocalDoc,
  type LocalKb,
} from './docs-store.ts';

function docLocalEdits(doc: LocalDoc) {
  return {
    title: doc.title,
    content: doc.content,
    icon: doc.icon,
    sortOrder: doc.sortOrder,
    pinned: doc.pinned,
    deletedAt: doc.deletedAt,
    attachmentIds: [...doc.attachmentIds],
    updatedAt: doc.updatedAt,
    localEditSeq: doc.localEditSeq,
    dirty: true,
  };
}

function kbLocalEdits(kb: LocalKb) {
  return {
    title: kb.title,
    description: kb.description,
    icon: kb.icon,
    sortOrder: kb.sortOrder,
    pinned: kb.pinned,
    deletedAt: kb.deletedAt,
    updatedAt: kb.updatedAt,
    localEditSeq: kb.localEditSeq,
    dirty: true,
  };
}

function docCopyOf(r: PushResult): DocSnapshot | null {
  const c = r.conflictCopy;
  return c && 'kbId' in c ? c : null;
}

export function applyDocResult(ctx: ApplyContext, pending: DocPendingMutation, r: PushResult): PushOutcome {
  const docs = ctx.docsStore;
  if (!docs) return 'none';
  if (pending.kind === 'delete') return applyDocDeleteResult(ctx, docs, pending, r);
  const doc = docs.getDoc(pending.entityId);
  if (!doc) {
    const cur = docs.getDocPending(pending.entityId);
    if (cur?.mutationId === pending.mutationId) docs.deleteDocPending(pending.entityId);
    return 'none';
  }
  const localNewer = doc.localEditSeq > pending.editSeq;
  const edits = docLocalEdits(doc);

  switch (r.status) {
    case 'applied':
    case 'merged':
    case 'duplicate': {
      const snap = r.doc;
      if (snap && snap.id === doc.id) {
        const clean = docFromSnapshot(snap);
        if (localNewer) docs.putDoc({ ...clean, ...edits, neverSynced: false });
        else docs.putDoc(clean);
        docs.deleteDocPending(doc.id);
        return r.status === 'duplicate' ? 'none' : 'pushed';
      }
      if (r.status === 'duplicate' && !snap) {
        docs.deleteDocPending(doc.id);
        return 'none';
      }
      return 'retry';
    }
    case 'conflict': {
      const snap = r.doc;
      const copySnap = docCopyOf(r);
      let copyId: string | null = null;
      if (!localNewer) {
        if (snap && snap.id === doc.id) docs.putDoc(docFromSnapshot(snap));
        else if (!snap) return 'retry';
      } else {
        docs.putDoc({
          ...doc,
          serverRev: snap && snap.id === doc.id ? snap.rev : doc.serverRev,
          dirty: true,
          neverSynced: false,
        });
      }
      if (copySnap) {
        copyId = copySnap.id;
        docs.putDoc(docFromSnapshot(copySnap));
      } else if (localNewer) {
        docs.putDoc({ ...doc, dirty: true });
      }
      docs.deleteDocPending(doc.id);
      ctx.notify({ type: 'docConflict', docId: doc.id, copyId });
      return 'conflict';
    }
    case 'gone': {
      docs.deleteDoc(doc.id);
      docs.deleteDocPending(doc.id);
      const copySnap = docCopyOf(r);
      let copyId: string | null = null;
      if (copySnap) {
        copyId = copySnap.id;
        const cleanCopy = docFromSnapshot(copySnap);
        if (localNewer) {
          docs.putDoc({ ...cleanCopy, ...edits, dirty: true });
          ctx.unblock(cleanCopy.id);
        } else {
          docs.putDoc(cleanCopy);
        }
      }
      ctx.notify({ type: 'docGone', docId: doc.id, copyId });
      return 'conflict';
    }
    case 'invalid': {
      docs.deleteDocPending(doc.id);
      ctx.block(doc.id);
      ctx.notify({ type: 'docInvalid', docId: doc.id, reason: r.reason ?? '数据不合法' });
      return 'none';
    }
    case 'missing':
      return 'missing';
    case 'retry':
    default:
      ctx.notify({ type: 'retry', noteId: null, reason: r.reason ?? '服务端要求重试' });
      return 'retry';
  }
}

function applyDocDeleteResult(ctx: ApplyContext, docs: DocsStore, pending: DocPendingMutation, r: PushResult): PushOutcome {
  switch (r.status) {
    case 'applied':
    case 'duplicate':
    case 'gone': {
      docs.deleteDoc(pending.entityId);
      docs.deleteDocPending(pending.entityId);
      return r.status === 'applied' ? 'pushed' : 'none';
    }
    case 'conflict': {
      const snap = r.doc;
      if (snap && snap.id === pending.entityId) {
        docs.putDoc(docFromSnapshot(snap));
        docs.deleteDocPending(pending.entityId);
        ctx.notify({ type: 'docRestored', docId: pending.entityId });
        return 'conflict';
      }
      return 'retry';
    }
    case 'invalid': {
      // 旧服务端不认 doc.delete：按快照恢复本地文档，保留 pending 并屏蔽（重启/升级后自动重推）
      docs.putDoc(docFromPayload(pending.payload as DocPutPayload, pending.entityId, pending.baseRev, ctx.now()));
      ctx.block(pending.entityId);
      ctx.notify({ type: 'docInvalid', docId: pending.entityId, reason: r.reason ?? '服务端尚不支持文档删除' });
      return 'none';
    }
    case 'retry':
    default:
      ctx.notify({ type: 'retry', noteId: null, reason: r.reason ?? '服务端要求重试' });
      return 'retry';
  }
}

export function applyKbResult(ctx: ApplyContext, pending: DocPendingMutation, r: PushResult): PushOutcome {
  const docs = ctx.docsStore;
  if (!docs) return 'none';
  if (pending.entityType !== 'kb') return 'none';
  if (pending.kind === 'delete') return applyKbDeleteResult(ctx, docs, pending, r);
  const kb = docs.getKb(pending.entityId);
  if (!kb) {
    const cur = docs.getDocPending(pending.entityId);
    if (cur?.mutationId === pending.mutationId) docs.deleteDocPending(pending.entityId);
    return 'none';
  }
  const localNewer = kb.localEditSeq > pending.editSeq;
  const edits = kbLocalEdits(kb);

  switch (r.status) {
    case 'applied':
    case 'merged':
    case 'duplicate': {
      const snap = r.kb;
      if (snap && snap.id === kb.id) {
        const clean = kbFromSnapshot(snap);
        if (localNewer) docs.putKb({ ...clean, ...edits, neverSynced: false });
        else docs.putKb(clean);
        docs.deleteDocPending(kb.id);
        return r.status === 'duplicate' ? 'none' : 'pushed';
      }
      if (r.status === 'duplicate' && !snap) {
        docs.deleteDocPending(kb.id);
        return 'none';
      }
      return 'retry';
    }
    case 'conflict': {
      const snap = r.kb;
      if (localNewer) {
        docs.putKb({ ...kb, serverRev: snap ? snap.rev : kb.serverRev, dirty: true, neverSynced: false });
      } else if (snap) {
        docs.putKb(kbFromSnapshot(snap));
      } else {
        return 'retry';
      }
      docs.deleteDocPending(kb.id);
      ctx.notify({ type: 'kbConflict', kbId: kb.id });
      return 'conflict';
    }
    case 'invalid': {
      docs.deleteDocPending(kb.id);
      ctx.block(kb.id);
      ctx.notify({ type: 'kbInvalid', kbId: kb.id });
      return 'none';
    }
    case 'missing':
      return 'missing';
    case 'retry':
    default:
      ctx.notify({ type: 'retry', noteId: null, reason: r.reason ?? '服务端要求重试' });
      return 'retry';
  }
}

function applyKbDeleteResult(ctx: ApplyContext, docs: DocsStore, pending: DocPendingMutation, r: PushResult): PushOutcome {
  switch (r.status) {
    case 'applied':
    case 'duplicate':
    case 'gone': {
      docs.deleteKb(pending.entityId);
      docs.deleteDocPending(pending.entityId);
      return r.status === 'applied' ? 'pushed' : 'none';
    }
    case 'conflict': {
      const snap = r.kb;
      if (snap && snap.id === pending.entityId) {
        docs.putKb(kbFromSnapshot(snap));
        docs.deleteDocPending(pending.entityId);
        ctx.notify({ type: 'kbRestored', kbId: pending.entityId });
        return 'conflict';
      }
      return 'retry';
    }
    case 'invalid': {
      docs.putKb(kbFromPayload(pending.payload as KbPutPayload, pending.entityId, pending.baseRev, ctx.now()));
      ctx.block(pending.entityId);
      ctx.notify({ type: 'kbInvalid', kbId: pending.entityId });
      return 'none';
    }
    case 'retry':
    default:
      ctx.notify({ type: 'retry', noteId: null, reason: r.reason ?? '服务端要求重试' });
      return 'retry';
  }
}
