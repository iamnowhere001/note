/** 本地笔记只读快照：按笔记版本号复用同一数组，非笔记刷新（主题/设置等）不触发后续派生重算。 */
import { useMemo, useRef } from 'react';
import type { LocalNote } from '@note/sync';
import type { WebNoteStore } from '../store/web-store.ts';

export function useNotesSnapshot(store: WebNoteStore, version: number): LocalNote[] {
  const memo = useRef<{ store: WebNoteStore; rev: number; list: LocalNote[] } | null>(null);
  return useMemo(() => {
    void version;
    const rev = store.noteRevision?.();
    if (rev !== undefined && memo.current && memo.current.store === store && memo.current.rev === rev) {
      return memo.current.list;
    }
    const list = store.listNotesReadonly?.() ?? store.listNotes();
    memo.current = rev !== undefined ? { store, rev, list } : null;
    return list;
  }, [store, version]);
}
