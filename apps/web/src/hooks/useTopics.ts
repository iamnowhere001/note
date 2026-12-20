/** 主题（保存的搜索）状态与副作用：列表存同步 settings，命中数由本地搜索派生 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { SyncEngine } from '@note/sync';
import { COPY, topicDeletedToast } from '../design/copy.ts';
import {
  addSavedSearch,
  newTopicId,
  readSavedSearches,
  removeSavedSearch,
  renameSavedSearch,
  writeSavedSearches,
  type SavedSearch,
  type TopicError,
  type TopicWithCount,
} from '../domain/search/savedSearches.ts';
import type { TopicMutationResult } from '../types.ts';
import type { NoteView } from '../domain/notes/view.ts';
import type { WebNoteStore } from '../store/web-store.ts';

export interface TopicDeps {
  engine: SyncEngine;
  store: WebNoteStore;
  version: number;
  refresh: () => void;
  scheduleSync: () => void;
  showToast: (message: string, actionLabel?: string, action?: () => void) => void;
  navigate: (hash: string) => void;
  activeTopicId: string | null;
  search: (query: string) => Promise<Array<{ note: NoteView; score: number }>>;
}

function errorMessage(error: TopicError): string {
  switch (error) {
    case 'empty-name':
      return COPY.topicNameEmpty;
    case 'name-too-long':
      return COPY.topicNameTooLong;
    case 'empty-query':
      return COPY.topicQueryEmpty;
    case 'query-too-long':
      return COPY.topicQueryTooLong;
    case 'duplicate':
      return COPY.topicDuplicate;
    case 'limit':
      return COPY.topicLimit;
    case 'not-found':
      return COPY.topicMissing;
  }
}

export function useTopics({
  engine,
  store,
  version,
  refresh,
  scheduleSync,
  showToast,
  navigate,
  activeTopicId,
  search,
}: TopicDeps) {
  const list = useMemo(() => {
    void version;
    return readSavedSearches(store.getSetting()?.value);
  }, [store, version]);
  const [counts, setCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const pairs = await Promise.all(
          list.map(async (t) => [t.id, (await search(t.query)).length] as const),
        );
        if (!cancelled) setCounts(Object.fromEntries(pairs));
      } catch {
        // 计数失败不影响主题本身与主题视图
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [list, search]);

  const topics: TopicWithCount[] = useMemo(
    () => list.map((topic) => ({ ...topic, count: counts[topic.id] ?? 0 })),
    [list, counts],
  );

  const saveList = useCallback(
    (next: SavedSearch[]) => {
      const value = writeSavedSearches(store.getSetting()?.value, next);
      engine.setSetting(value);
      refresh();
      scheduleSync();
    },
    [engine, refresh, scheduleSync, store],
  );

  const saveTopic = useCallback(
    (name: string, query: string): TopicMutationResult => {
      const res = addSavedSearch(list, { id: newTopicId(), name, query, createdAt: Date.now() });
      if (!res.ok) return { ok: false, message: errorMessage(res.error) };
      saveList(res.list);
      return { ok: true, id: res.item.id };
    },
    [list, saveList],
  );

  const renameTopic = useCallback(
    (id: string, name: string): TopicMutationResult => {
      const res = renameSavedSearch(list, id, name);
      if (!res.ok) return { ok: false, message: errorMessage(res.error) };
      saveList(res.list);
      return { ok: true };
    },
    [list, saveList],
  );

  const deleteTopic = useCallback(
    (id: string) => {
      const res = removeSavedSearch(list, id);
      if (!res.ok) return;
      saveList(res.list);
      if (activeTopicId === id) navigate('#/');
      showToast(topicDeletedToast(res.removed.name), COPY.undo, () => saveList(list));
    },
    [activeTopicId, list, navigate, saveList, showToast],
  );

  return { topics, saveTopic, renameTopic, deleteTopic };
}
