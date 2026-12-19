/** 本地写操作：永远先写本地（同步引擎只改本地库），云端由 scheduleSync 在后台追 */
import { useCallback } from 'react';
import { tagNameKey } from '@note/core';
import type { SyncEngine } from '@note/sync';
import { COPY } from './copy.ts';
import type { LocalStorageNoteStore } from './store.ts';

export interface NoteActionDeps {
  engine: SyncEngine;
  store: LocalStorageNoteStore;
  refresh: () => void;
  scheduleSync: () => void;
  showToast: (message: string, actionLabel?: string, action?: () => void) => void;
  navigate: (hash: string) => void;
  onCreated: () => void;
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
  const createNote = useCallback(
    (content: string) => {
      engine.createNote({ content });
      onCreated();
      refresh();
      scheduleSync();
    },
    [engine, onCreated, refresh, scheduleSync],
  );
  const onPin = useCallback(
    (id: string) => {
      const n = store.getNote(id);
      if (!n) return;
      engine.editNote(id, { pinned: !n.pinned });
      refresh();
      scheduleSync();
    },
    [engine, refresh, scheduleSync, store],
  );
  const onEdit = useCallback(
    (id: string, content: string) => {
      engine.editNote(id, { content });
      refresh();
      scheduleSync();
    },
    [engine, refresh, scheduleSync],
  );
  const onDelete = useCallback(
    (id: string) => {
      engine.editNote(id, { deletedAt: Date.now() });
      refresh();
      scheduleSync();
      showToast(COPY.movedToTrash, COPY.undo, () => {
        engine.editNote(id, { deletedAt: null });
        refresh();
        scheduleSync();
      });
    },
    [engine, refresh, scheduleSync, showToast],
  );
  const onRestore = useCallback(
    (id: string) => {
      engine.editNote(id, { deletedAt: null });
      refresh();
      scheduleSync();
    },
    [engine, refresh, scheduleSync],
  );
  const onDeleteForever = useCallback(
    (id: string) => {
      store.deleteNote(id);
      store.deletePending(id);
      refresh();
    },
    [refresh, store],
  );
  const onTag = useCallback((name: string) => navigate(`#/tags/${encodeURIComponent(tagNameKey(name))}`), [navigate]);

  return { createNote, onPin, onEdit, onDelete, onRestore, onDeleteForever, onTag };
}
