/** 文档域只读快照与本机历史 hooks（M66-03）；按 docRevision 复用数组，避免无关刷新重算。 */
import { useMemo, useRef } from 'react';
import type { DocHistoryEntry, LocalDoc, LocalKb } from '@note/sync';
import type { WebNoteStore } from '../store/web-store.ts';
import { useAsyncResource } from './useAsyncResource.ts';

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

/** 文档本机版本历史：打开时读取，关闭或切换文档时清空并丢弃过期结果 */
export function useDocsHistory(
  store: WebNoteStore,
  docId: string | null,
  version: number,
): { entries: DocHistoryEntry[]; loading: boolean } {
  const { data, loading } = useAsyncResource<DocHistoryEntry[]>(
    () => {
      const id = docId ?? '';
      return store.fetchDocHistory ? store.fetchDocHistory(id) : Promise.resolve(store.listDocHistory?.(id) ?? []);
    },
    [store, docId, version],
    () => [],
    { enabled: docId !== null },
  );
  return { entries: data, loading };
}