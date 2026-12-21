/** 本地写操作：永远先写本地（同步引擎只改本地库），云端由 scheduleSync 在后台追 */
import { useCallback } from 'react';
import { tagNameKey } from '@note/core';
import type { SyncEngine } from '@note/sync';
import { COPY } from '../design/copy.ts';
import { linkAttachmentsToNote } from '../domain/transfer/attachment-registry.ts';
import type { WebNoteStore } from '../store/web-store.ts';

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
        showToast(err instanceof Error && err.name === 'StorageFullError' ? COPY.storageFull : '本地写入失败，请稍后重试');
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
      if (!ok) throw new Error('本地写入失败');
      onCreated(createdId);
      refresh();
      scheduleSync();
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
      if (!guarded(() => store.deleteNote(id))) return;
      store.deletePending(id);
      refresh();
    },
    [guarded, refresh, store],
  );
  const onTag = useCallback((name: string) => navigate(`#/tags/${encodeURIComponent(tagNameKey(name))}`), [navigate]);

  return { createNote, onPin, onEdit, onDelete, onRestore, onDeleteForever, onResolveConflict, onTag };
}
