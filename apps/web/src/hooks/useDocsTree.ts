/** 文档树展开状态与滚动位置（按知识库记 local_meta，M68-01）。 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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

/** 滚动停止后写盘延迟：滚动事件只改 ref，不触发重渲染，避免整页（含正文）每帧重算 */
const SCROLL_PERSIST_MS = 200;

export function useDocsTree(store: DocsStore, kbId: string): DocsTreeUiState {
  const initial = useRef<{ expanded: Set<string>; scrollTop: number } | null>(null);
  if (initial.current === null) {
    const saved = readDocsTreeState(store, kbId);
    initial.current = { expanded: new Set(saved.expanded), scrollTop: saved.scrollTop ?? 0 };
  }
  const [expanded, setExpandedState] = useState<Set<string>>(initial.current.expanded);
  const expandedRef = useRef(expanded);
  const scrollRef = useRef(initial.current.scrollTop);
  const scrollTimer = useRef<number | null>(null);

  const persist = useCallback(() => {
    writeDocsTreeState(store, kbId, { expanded: [...expandedRef.current], scrollTop: scrollRef.current });
  }, [store, kbId]);

  const commit = useCallback(
    (next: Set<string>) => {
      if (next === expandedRef.current) return;
      expandedRef.current = next;
      setExpandedState(next);
      if (scrollTimer.current !== null) {
        window.clearTimeout(scrollTimer.current);
        scrollTimer.current = null;
      }
      persist();
    },
    [persist],
  );

  const toggle = useCallback(
    (id: string) => {
      const prev = expandedRef.current;
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      commit(next);
    },
    [commit],
  );

  const expand = useCallback(
    (ids: readonly string[]) => {
      if (ids.length === 0) return;
      const prev = expandedRef.current;
      if (ids.every((id) => prev.has(id))) return;
      const next = new Set(prev);
      for (const id of ids) next.add(id);
      commit(next);
    },
    [commit],
  );

  const setExpanded = useCallback(
    (ids: Iterable<string>) => {
      commit(new Set(ids));
    },
    [commit],
  );

  const setScrollTop = useCallback(
    (top: number) => {
      if (scrollRef.current === top) return;
      scrollRef.current = top;
      if (scrollTimer.current !== null) window.clearTimeout(scrollTimer.current);
      scrollTimer.current = window.setTimeout(() => {
        scrollTimer.current = null;
        persist();
      }, SCROLL_PERSIST_MS);
    },
    [persist],
  );

  // 卸载或切换知识库时补写尚未落盘的滚动位置
  useEffect(
    () => () => {
      if (scrollTimer.current !== null) {
        window.clearTimeout(scrollTimer.current);
        scrollTimer.current = null;
        persist();
      }
    },
    [persist],
  );

  return useMemo(
    () => ({ expanded, toggle, expand, setExpanded, scrollTop: scrollRef.current, setScrollTop }),
    [expanded, toggle, expand, setExpanded, setScrollTop],
  );
}
