import type { NoteHistoryEntry } from '@note/sync';
import type { WebNoteStore } from '../store/web-store.ts';
import { useAsyncResource } from './useAsyncResource.ts';

/** 版本历史弹窗（M6-07）：打开时读取本机历史；关闭或切换笔记时丢弃过期结果 */
export function useNoteHistory(
  store: WebNoteStore,
  noteId: string | null,
  version: number,
): { entries: NoteHistoryEntry[]; loading: boolean } {
  const { data, loading } = useAsyncResource<NoteHistoryEntry[]>(
    () => store.listHistory(noteId ?? ''),
    [store, noteId, version],
    () => [],
    { enabled: noteId !== null },
  );
  return { entries: data, loading };
}