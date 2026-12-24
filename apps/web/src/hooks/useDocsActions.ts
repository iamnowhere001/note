/** 知识库/文档 UI 写动作封装（M68-01）：组件只调用语义动作；结构操作与删除附 6s 可撤销轻提示。 */
import { useCallback, useMemo } from 'react';
import { uuidv7, type DocIcon } from '@note/core';
import type { LocalDoc, LocalKb } from '@note/sync';
import { DOCS_COPY } from '../design/docsCopy.ts';
import { createDoc, createKb, restoreDoc, restoreKb, softDeleteDoc, softDeleteKb, updateDoc, updateKb } from '../domain/docs/localActions.ts';
import { displayedOrderPatches, visibleKbs, type DocsSortKey } from '../domain/docs/kbView.ts';
import { siblingsOf, resolveDrop, type DropPosition, type MoveReject } from '../domain/docs/tree.ts';
import {
  applyMove,
  applyOrderPatches,
  applyPin,
  applyRename,
  applyReorder,
  revertStructUndo,
  type MoveOutcome,
  type StructUndoEntry,
} from '../domain/docs/treeActions.ts';
import { docsDocHash } from '../app/router.ts';
import type { WebNoteStore } from '../store/web-store.ts';

export type DocsToast = (message: string, actionLabel?: string, action?: () => void) => void;

export interface KbInfoInput {
  title: string;
  description: string;
  icon?: DocIcon | null;
}

async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function useDocsActions(store: WebNoteStore, showToast: DocsToast, refresh?: () => void) {
  const done = useCallback(() => {
    refresh?.();
  }, [refresh]);

  const offerUndo = useCallback(
    (entry: StructUndoEntry | null, message: string) => {
      if (!entry) return;
      showToast(message, DOCS_COPY.docsUndo, () => {
        revertStructUndo(store, entry, { newId: uuidv7 });
        done();
      });
    },
    [done, store, showToast],
  );

  const createKbWithInfo = useCallback(
    (input: KbInfoInput): LocalKb => {
      const kb = createKb(store, input, { newId: uuidv7 });
      done();
      return kb;
    },
    [done, store],
  );

  const saveKbInfo = useCallback(
    (kbId: string, input: KbInfoInput): LocalKb => {
      const kb = updateKb(store, kbId, input, { newId: uuidv7 });
      done();
      return kb;
    },
    [done, store],
  );

  const pinKb = useCallback(
    (kbId: string, pinned: boolean) => {
      updateKb(store, kbId, { pinned }, { newId: uuidv7 });
      done();
    },
    [done, store],
  );

  const reorderKbs = useCallback(
    (orderedIds: readonly string[]) => {
      const current = visibleKbs(store.listKbs());
      if (orderedIds.length !== current.length || orderedIds.some((id) => !current.some((k) => k.id === id))) return;
      orderedIds.forEach((id, i) => {
        const kb = current.find((k) => k.id === id);
        if (!kb) return;
        const sortOrder = (i + 1) * 1024;
        if (kb.sortOrder !== sortOrder) updateKb(store, id, { sortOrder }, { newId: uuidv7 });
      });
      done();
    },
    [done, store],
  );

  const moveKb = useCallback(
    (kbId: string, delta: -1 | 1) => {
      const list = visibleKbs(store.listKbs()).map((k) => k.id);
      const from = list.indexOf(kbId);
      const to = from + delta;
      if (from < 0 || to < 0 || to >= list.length) return;
      [list[from], list[to]] = [list[to]!, list[from]!];
      reorderKbs(list);
    },
    [reorderKbs, store],
  );

  const undoSofDeleteKb = useCallback(
    (kb: LocalKb) => {
      softDeleteKb(store, kb.id, { newId: uuidv7 });
      done();
      showToast(DOCS_COPY.docsKbDeletedToast(kb.title), DOCS_COPY.docsUndo, () => {
        restoreKb(store, kb.id, { newId: uuidv7 });
        done();
      });
    },
    [done, showToast, store],
  );

  const createDocIn = useCallback(
    (kbId: string, parentId: string | null = null): LocalDoc => {
      const doc = createDoc(store, { kbId, parentId }, { newId: uuidv7 });
      done();
      return doc;
    },
    [done, store],
  );

  const renameDoc = useCallback(
    (docId: string, title: string) => {
      const entry = applyRename(store, docId, title, { newId: uuidv7 });
      done();
      offerUndo(entry, DOCS_COPY.docsRenamed);
    },
    [done, offerUndo, store],
  );

  const pinDoc = useCallback(
    (docId: string, pinned: boolean) => {
      const entry = applyPin(store, docId, pinned, { newId: uuidv7 });
      done();
      offerUndo(entry, pinned ? DOCS_COPY.docsPinned : DOCS_COPY.docsUnpinned);
    },
    [done, offerUndo, store],
  );

  const setDocIcon = useCallback(
    (docId: string, icon: DocIcon | null) => {
      updateDoc(store, docId, { icon }, { newId: uuidv7 });
      done();
    },
    [done, store],
  );

  const dropDoc = useCallback(
    (kbId: string, sortKey: DocsSortKey, docId: string, targetId: string | null, position: DropPosition): boolean => {
      // 非手动排序下先固化显示顺序，落点索引才与眼前顺序一致；调用方随后切回手动排序
      if (sortKey !== 'manual') {
        applyOrderPatches(store, displayedOrderPatches(store.listDocs(), kbId, sortKey), { newId: uuidv7 });
      }
      const all = store.listDocs();
      const drop = resolveDrop(all, kbId, docId, targetId, position);
      if (!drop) return false;
      const out = applyMove(store, docId, { kbId, parentId: drop.parentId, index: drop.index }, { newId: uuidv7 });
      if (!out.ok) return false;
      done();
      offerUndo(out.undo, DOCS_COPY.docsMoved);
      return true;
    },
    [done, offerUndo, store],
  );

  const moveDocTo = useCallback(
    (docId: string, targetKbId: string, parentId: string | null): MoveOutcome | { ok: false; reason: MoveReject } => {
      const index = siblingsOf(store.listDocs(), targetKbId, parentId, docId).length;
      const out = applyMove(store, docId, { kbId: targetKbId, parentId, index }, { newId: uuidv7 });
      if (out.ok) {
        done();
        offerUndo(out.undo, DOCS_COPY.docsMoved);
      }
      return out;
    },
    [done, offerUndo, store],
  );

  const reorderDocs = useCallback(
    (kbId: string, parentId: string | null, orderedIds: readonly string[]) => {
      const entry = applyReorder(store, kbId, parentId, orderedIds, { newId: uuidv7 });
      done();
      offerUndo(entry, DOCS_COPY.docsReordered);
    },
    [done, offerUndo, store],
  );

  const deleteDoc = useCallback(
    (docId: string) => {
      const doc = store.getDoc(docId);
      if (!doc || doc.deletedAt !== null) return;
      softDeleteDoc(store, docId, { newId: uuidv7 });
      done();
      const title = doc.title.trim().length > 0 ? doc.title : DOCS_COPY.docsUnnamed;
      showToast(DOCS_COPY.docsDocDeletedToast(title), DOCS_COPY.docsUndo, () => {
        restoreDoc(store, docId, { newId: uuidv7 });
        done();
      });
    },
    [done, showToast, store],
  );

  const copyDocLink = useCallback(
    async (kbId: string, docId: string) => {
      const url = `${location.origin}${location.pathname}${docsDocHash(kbId, docId)}`;
      const ok = await writeClipboard(url);
      showToast(ok ? DOCS_COPY.docsLinkCopied : DOCS_COPY.docsLinkCopyFailed);
    },
    [showToast],
  );

  return useMemo(
    () => ({
      createKbWithInfo,
      saveKbInfo,
      pinKb,
      reorderKbs,
      moveKb,
      deleteKb: undoSofDeleteKb,
      createDocIn,
      renameDoc,
      pinDoc,
      setDocIcon,
      dropDoc,
      moveDocTo,
      reorderDocs,
      deleteDoc,
      copyDocLink,
    }),
    [
      copyDocLink,
      createDocIn,
      createKbWithInfo,
      deleteDoc,
      dropDoc,
      moveDocTo,
      moveKb,
      pinDoc,
      pinKb,
      renameDoc,
      reorderDocs,
      reorderKbs,
      saveKbInfo,
      setDocIcon,
      undoSofDeleteKb,
    ],
  );
}

export type DocsActions = ReturnType<typeof useDocsActions>;