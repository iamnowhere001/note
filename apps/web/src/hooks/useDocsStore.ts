/** 文档域只读快照与本机历史 hooks（M66-03）；按 docRevision 复用数组，避免无关刷新重算。 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { DocHistoryEntry, LocalDoc, LocalKb } from '@note/sync';
import type { WebNoteStore } from '../store/web-store.ts';

export interface DocsSnapshot {
  kbs: LocalKb[];
  docs: LocalDoc[];
  revision: number;
}

export function useDocsSnapshot(store: WebNoteStore, version: number): DocsSnapshot {
  const memo = useRef<{ store: WebNoteStore; rev: number; snap: DocsSnapshot } | null>(null);
  return useMemo(() => {
    void version;
    const rev = store.docRevision?.() ?? -1;
    if (memo.current && memo.current.store === store && memo.current.rev === rev && rev !== -1) return memo.current.snap;
    const snap: DocsSnapshot = { kbs: store.listKbs(), docs: store.listDocs(), revision: rev };
    memo.current = { store, rev, snap };
    return snap;
  }, [store, version]);
}

export function useDocsHistory(
  store: WebNoteStore,
  docId: string | null,
  version: number,
): { entries: DocHistoryEntry[]; loading: boolean } {
  const [entries, setEntries] = useState<DocHistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (docId === null) {
      setEntries([]);
      return;
    }
    let stale = false;
    setLoading(true);
    const load = store.fetchDocHistory ? store.fetchDocHistory(docId) : Promise.resolve(store.listDocHistory?.(docId) ?? []);
    void load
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
  }, [docId, store, version]);
  return { entries, loading };
}
