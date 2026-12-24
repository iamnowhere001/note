/** 文档树展开状态与滚动位置（按知识库记 local_meta，M68-01）。 */
import { useCallback, useState } from 'react';
import type { DocsStore } from '@note/sync';
import { readDocsTreeState, writeDocsTreeState } from '../domain/docs/prefs.ts';

export interface DocsTreeUiState {
  expanded: Set<string>;
  toggle: (id: string) => void;
  expand: (ids: readonly string[]) => void;
  setExpanded: (ids: Iterable<string>) => void;
  scrollTop: number;
  setScrollTop: (top: number) => void;
}

interface UiSnapshot {
  expanded: Set<string>;
  scrollTop: number;
}

export function useDocsTree(store: DocsStore, kbId: string): DocsTreeUiState {
  const [state, setState] = useState<UiSnapshot>(() => {
    const saved = readDocsTreeState(store, kbId);
    return { expanded: new Set(saved.expanded), scrollTop: saved.scrollTop ?? 0 };
  });

  const update = useCallback(
    (fn: (prev: UiSnapshot) => UiSnapshot) => {
      setState((prev) => {
        const next = fn(prev);
        if (next === prev) return prev;
        writeDocsTreeState(store, kbId, { expanded: [...next.expanded], scrollTop: next.scrollTop });
        return next;
      });
    },
    [kbId, store],
  );

  const toggle = useCallback(
    (id: string) => {
      update((prev) => {
        const expanded = new Set(prev.expanded);
        if (expanded.has(id)) expanded.delete(id);
        else expanded.add(id);
        return { expanded, scrollTop: prev.scrollTop };
      });
    },
    [update],
  );

  const expand = useCallback(
    (ids: readonly string[]) => {
      if (ids.length === 0) return;
      update((prev) => {
        if (ids.every((id) => prev.expanded.has(id))) return prev;
        const expanded = new Set(prev.expanded);
        for (const id of ids) expanded.add(id);
        return { expanded, scrollTop: prev.scrollTop };
      });
    },
    [update],
  );

  const setExpanded = useCallback(
    (ids: Iterable<string>) => {
      update((prev) => ({ expanded: new Set(ids), scrollTop: prev.scrollTop }));
    },
    [update],
  );

  const setScrollTop = useCallback(
    (top: number) => {
      update((prev) => (prev.scrollTop === top ? prev : { expanded: prev.expanded, scrollTop: top }));
    },
    [update],
  );

  return { expanded: state.expanded, toggle, expand, setExpanded, scrollTop: state.scrollTop, setScrollTop };
}