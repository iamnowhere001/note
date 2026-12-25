/** 本机版本历史面板状态（M68-05）：抽屉开关、选中条目、重命名/删除/恢复动作。 */
import { useCallback, useState } from 'react';
import { uuidv7 } from '@note/core';
import type { DocHistoryEntry, LocalDoc } from '@note/sync';
import { extractAttachmentIds } from '../../domain/docs/assets.ts';
import { updateDoc } from '../../domain/docs/localActions.ts';
import { useDocsHistory } from '../../hooks/useDocsStore.ts';
import type { WebNoteStore } from '../../store/web-store.ts';

export function useDocHistoryPanel(store: WebNoteStore, doc: LocalDoc, version: number, refresh?: () => void) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const history = useDocsHistory(store, open ? doc.id : null, version + tick);
  const selectedEntry = selected === null ? null : history.entries.find((e) => e.id === selected) ?? null;

  const select = useCallback((id: number | null) => setSelected(id), []);
  const close = useCallback(() => {
    setSelected(null);
    setOpen(false);
  }, []);
  const openPanel = useCallback(() => {
    setSelected(null);
    setOpen(true);
    setTick((t) => t + 1);
  }, []);
  const rename = useCallback(
    (id: number, name: string | null) => {
      store.renameDocHistory?.(id, name);
      setTick((t) => t + 1);
    },
    [store],
  );
  const remove = useCallback(
    (id: number) => {
      store.deleteDocHistory?.(id);
      setTick((t) => t + 1);
    },
    [store],
  );
  const restore = useCallback(
    (entry: DocHistoryEntry) => {
      try {
        updateDoc(
          store,
          doc.id,
          { title: entry.title, content: entry.content, attachmentIds: extractAttachmentIds(entry.content) },
          { newId: uuidv7, forceHistory: true },
        );
      } catch {
        return;
      }
      setSelected(null);
      setTick((t) => t + 1);
      refresh?.();
    },
    [doc.id, refresh, store],
  );

  return {
    open,
    entries: history.entries,
    loading: history.loading,
    selectedId: selectedEntry ? selectedEntry.id : null,
    selectedEntry,
    openPanel,
    close,
    select,
    rename,
    remove,
    restore,
  };
}
