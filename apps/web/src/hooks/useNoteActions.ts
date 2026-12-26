/** 本地写操作：永远先写本地（同步引擎只改本地库），云端由 scheduleSync 在后台追 */
import { useCallback } from 'react';
import { tagNameKey } from '@note/core';
import type { LocalNote, SyncEngine } from '@note/sync';
import { COPY, notesMovedToTrash, tagAddedMany, tagAddNone } from '../design/copy.ts';
import { planAddTag, type TagAddChange } from '../domain/tags/tagView.ts';
import { parseComposerTagInput } from '../domain/tags/tagRename.ts';
import { linkAttachmentsToNote } from '../domain/transfer/attachment-registry.ts';
import type { WebNoteStore } from '../store/web-store.ts';

/** 删除笔记时尽力清掉本机批注缓存（ADR-0033 §9）：动态加载，避免把批注内核带进首屏 */
export function clearNoteAnnotations(id: string): void {
  void import('../domain/ai/annotation.ts')
    .then((m) => m.removeAnnotationsForNote(id))
    .catch(() => {});
}

export interface NoteActionDeps {
  engine: SyncEngine;
  store: WebNoteStore;
  refresh: () => void;
  scheduleSync: () => void;
  showToast: (message: string, actionLabel?: string, action?: () => void) => void;
  navigate: (hash: string) => void;
  onCreated: (id: string) => void;
}

export function useNoteActions({
  engine,
  store,
  refresh,
  scheduleSync,
  showToast,
  navigate,
  onCreated,
}: NoteActionDeps) {
  const guarded = useCallback(
    (fn: () => void): boolean => {
      try {
        fn();
        return true;
      } catch (err) {
        showToast(err instanceof Error && err.name === 'StorageFullError' ? COPY.storageFull : COPY.localWriteFailed);
        return false;
      }
    },
    [showToast],
  );

  const createNote = useCallback(
    (content: string, attachmentIds: string[] = [], unlockAt: number | null = null) => {
      let createdId = '';
      const ok = guarded(() => {
        const created = engine.createNote({ content, attachmentIds, unlockAt });
        linkAttachmentsToNote(attachmentIds, created.id);
        createdId = created.id;
      });
      if (!ok) throw new Error(COPY.localWriteFailed);
      onCreated(createdId);
      refresh();
      scheduleSync();
      return createdId;
    },
    [engine, guarded, onCreated, refresh, scheduleSync],
  );
  const onPin = useCallback(
    (id: string) => {
      const n = store.getNote(id);
      if (!n) return;
      if (!guarded(() => engine.editNote(id, { pinned: !n.pinned }))) return;
      refresh();
      scheduleSync();
    },
    [engine, guarded, refresh, scheduleSync, store],
  );
  const onEdit = useCallback(
    (id: string, content: string, attachmentIds?: string[]) => {
      if (!guarded(() => engine.editNote(id, attachmentIds ? { content, attachmentIds } : { content }))) return;
      if (attachmentIds && attachmentIds.length > 0) linkAttachmentsToNote(attachmentIds, id);
      refresh();
      scheduleSync();
    },
    [engine, guarded, refresh, scheduleSync],
  );
  const onDelete = useCallback(
    (id: string) => {
      if (!guarded(() => engine.editNote(id, { deletedAt: Date.now() }))) return;
      clearNoteAnnotations(id);
      refresh();
      scheduleSync();
      showToast(COPY.movedToTrash, COPY.undo, () => {
        if (!guarded(() => engine.editNote(id, { deletedAt: null }))) return;
        refresh();
        scheduleSync();
      });
    },
    [engine, guarded, refresh, scheduleSync, showToast],
  );
  /** 多选批量移入回收站：一次写入、一次提示，撤销恢复整批 */
  const onDeleteMany = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      const deletedAt = Date.now();
      const applied: string[] = [];
      for (const id of ids) {
        try {
          engine.editNote(id, { deletedAt });
          applied.push(id);
        } catch (err) {
          showToast(err instanceof Error && err.name === 'StorageFullError' ? COPY.storageFull : COPY.localWriteFailed);
          break;
        }
      }
      if (applied.length === 0) return;
      for (const id of applied) clearNoteAnnotations(id);
      refresh();
      scheduleSync();
      showToast(notesMovedToTrash(applied.length), COPY.undo, () => {
        for (const id of applied) {
          try {
            engine.editNote(id, { deletedAt: null });
          } catch {
            // 撤销中断时保留已恢复部分
          }
        }
        refresh();
        scheduleSync();
      });
    },
    [engine, refresh, scheduleSync, showToast],
  );
  /** 多选批量添加标签：内容改写走普通编辑，一次提示并支持整批撤销 */
  const onAddTagMany = useCallback(
    (ids: string[], tagName: string) => {
      const parsed = parseComposerTagInput(tagName);
      if (!parsed.ok || ids.length === 0) return;
      const picked = ids
        .map((id) => store.getNote(id))
        .filter((n): n is LocalNote => n != null && n.deletedAt === null);
      const plan = planAddTag(picked, parsed.name);
      if (plan.length === 0) {
        showToast(tagAddNone(parsed.name));
        return;
      }
      const applied: TagAddChange[] = [];
      for (const change of plan) {
        try {
          engine.editNote(change.id, { content: change.after });
          applied.push(change);
        } catch (err) {
          showToast(err instanceof Error && err.name === 'StorageFullError' ? COPY.storageFull : COPY.localWriteFailed);
          break;
        }
      }
      if (applied.length === 0) return;
      refresh();
      scheduleSync();
      showToast(tagAddedMany(applied.length, parsed.name), COPY.undo, () => {
        for (const change of applied) {
          try {
            engine.editNote(change.id, { content: change.before });
          } catch {
            // 撤销中断时保留已恢复部分
          }
        }
        refresh();
        scheduleSync();
      });
    },
    [engine, store, refresh, scheduleSync, showToast],
  );
  const onRestore = useCallback(
    (id: string) => {
      if (!guarded(() => engine.editNote(id, { deletedAt: null }))) return;
      refresh();
      scheduleSync();
    },
    [engine, guarded, refresh, scheduleSync],
  );
  const onResolveConflict = useCallback(
    (originalId: string, copyId: string, patch: { content?: string; pinned?: boolean; attachmentIds?: string[] }) => {
      const ok = guarded(() => {
        if (patch.content !== undefined || patch.pinned !== undefined || patch.attachmentIds !== undefined) {
          engine.editNote(originalId, patch);
        }
        engine.editNote(copyId, { deletedAt: Date.now() });
      });
      if (!ok) return;
      clearNoteAnnotations(copyId);
      refresh();
      scheduleSync();
      showToast(COPY.movedToTrash, COPY.undo, () => {
        if (!guarded(() => engine.editNote(copyId, { deletedAt: null }))) return;
        refresh();
        scheduleSync();
      });
    },
    [engine, guarded, refresh, scheduleSync, showToast],
  );
  const onDeleteForever = useCallback(
    (id: string) => {
      if (!guarded(() => engine.purgeNote(id))) return;
      clearNoteAnnotations(id);
      refresh();
      scheduleSync();
    },
    [engine, guarded, refresh, scheduleSync],
  );
  /** 清空回收站：逐张彻底删除（已同步的登记 note.delete 待发，未同步的直接删本地） */
  const onEmptyTrash = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      let applied = 0;
      for (const id of ids) {
        try {
          engine.purgeNote(id);
          applied += 1;
        } catch (err) {
          showToast(err instanceof Error && err.name === 'StorageFullError' ? COPY.storageFull : COPY.localWriteFailed);
          break;
        }
      }
      if (applied === 0) return;
      for (const id of ids) clearNoteAnnotations(id);
      refresh();
      scheduleSync();
    },
    [engine, refresh, scheduleSync, showToast],
  );
  const onTag = useCallback((name: string) => navigate(`#/tags/${encodeURIComponent(tagNameKey(name))}`), [navigate]);

  return { createNote, onPin, onEdit, onDelete, onDeleteMany, onAddTagMany, onRestore, onDeleteForever, onEmptyTrash, onResolveConflict, onTag };
}
