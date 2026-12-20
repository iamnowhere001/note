import { useEffect, useState } from 'react';
import type { NoteHistoryEntry } from '@note/sync';
import type { WebNoteStore } from '../store/web-store.ts';

/** 版本历史弹窗（M6-07）：打开时读取本机历史；关闭或切换卡片时丢弃过期结果 */
export function useNoteHistory(store: WebNoteStore, noteId: string | null, version: number): { entries: NoteHistoryEntry[]; loading: boolean } {
  const [entries, setEntries] = useState<NoteHistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (noteId === null) return;
    let stale = false;
    setLoading(true);
    setEntries([]);
    void store
      .listHistory(noteId)
      .then((list) => {
        if (stale) return;
        setEntries(list);
        setLoading(false);
      })
      .catch(() => {
        if (!stale) setLoading(false);
      });
    return () => {
      stale = true;
    };
  }, [noteId, store, version]);
  return { entries, loading };
}
