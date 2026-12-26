/** 知识库/文档 UI 写动作封装（M68-01）：组件只调用语义动作；结构操作与删除附 6s 可撤销轻提示。 */
import { useCallback, useMemo } from 'react';
import { uuidv7, type DocIcon } from '@note/core';
import type { LocalDoc, LocalKb } from '@note/sync';
import { DOCS_COPY } from '../design/docsCopy.ts';
import { createDoc, createKb, restoreDoc, restoreKb, softDeleteDoc, softDeleteKb, updateDoc, updateKb } from '../domain/docs/localActions.ts';
import { planMarkdownImport, type MarkdownSkipReason } from '../domain/docs/importMarkdown.ts';
import { visibleKbs } from '../domain/docs/kbView.ts';
import { siblingsOf, resolveDrop, type DropPosition, type MoveReject } from '../domain/docs/tree.ts';
import {
  applyMove,
  applyPin,
  applyRename,
  applyReorder,
  revertStructUndo,
  type MoveOutcome,
  type StructUndoEntry,
} from '../domain/docs/treeActions.ts';
import { docsDocHash } from '../app/router.ts';
import { exportDocMarkdown as saveDocMarkdown, exportKbDocsZip } from '../app/docsExport.ts';
import type { WebNoteStore } from '../store/web-store.ts';

export type DocsToast = (message: string, actionLabel?: string, action?: () => void) => void;

/** 批量导入文件的最小读取接口（组件传 File；单测可传任意带 arrayBuffer 的对象） */
export interface PickedMarkdownFile {
  name: string;
  arrayBuffer(): Promise<ArrayBuffer>;
}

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
    (kbId: string, docId: string, targetId: string | null, position: DropPosition): boolean => {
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

  const importMarkdownFiles = useCallback(
    async (kbId: string, files: readonly PickedMarkdownFile[]) => {
      if (files.length === 0) return;
      let created = 0;
      try {
        const uploads = [];
        for (const file of files) uploads.push({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) });
        const plan = planMarkdownImport(uploads);
        for (const doc of plan.docs) {
          createDoc(store, { kbId, parentId: null, title: doc.title, content: doc.content }, { newId: uuidv7 });
          created += 1;
        }
        if (created > 0) done();
        const skipped: Record<MarkdownSkipReason, number> = { unsupported: 0, encoding: 0, 'too-large': 0 };
        for (const item of plan.skipped) skipped[item.reason] += 1;
        const reasons: string[] = [];
        if (skipped.unsupported > 0) reasons.push(DOCS_COPY.docsImportSkipType(skipped.unsupported));
        if (skipped.encoding > 0) reasons.push(DOCS_COPY.docsImportSkipEncoding(skipped.encoding));
        if (skipped['too-large'] > 0) reasons.push(DOCS_COPY.docsImportSkipTooLarge(skipped['too-large']));
        const head = created > 0 ? DOCS_COPY.docsImportDone(created) : DOCS_COPY.docsImportNone;
        showToast(reasons.length > 0 ? `${head}；${DOCS_COPY.docsImportSkippedPrefix}${reasons.join('、')}` : head);
      } catch {
        if (created > 0) done();
        showToast(DOCS_COPY.docsImportFailed);
      }
    },
    [done, showToast, store],
  );

  const exportDocMarkdown = useCallback(
    (docId: string) => {
      const doc = store.getDoc(docId);
      if (!doc || doc.deletedAt !== null) return;
      saveDocMarkdown(doc, showToast);
    },
    [showToast, store],
  );

  const exportKbDocs = useCallback(
    (kbId: string, docIds: readonly string[]) => {
      const kb = store.listKbs().find((k) => k.id === kbId);
      if (!kb || kb.deletedAt !== null || docIds.length === 0) return;
      const docs = store.listDocs().filter((d) => d.kbId === kbId && d.deletedAt === null);
      exportKbDocsZip(kb, docs, new Set(docIds), showToast);
    },
    [showToast, store],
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
      importMarkdownFiles,
      exportDocMarkdown,
      exportKbDocs,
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
      exportDocMarkdown,
      exportKbDocs,
      importMarkdownFiles,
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