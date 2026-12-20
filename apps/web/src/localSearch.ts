/** 本地搜索统一入口：直接搜索（FTS / 暴力）+ 拼音派生匹配（拼音表按需加载，不占首屏） */
import type { NoteView } from './view.ts';
import type { WebNoteStore } from './web-store.ts';
import { hasPinyinQuery, loadPinyinTable, searchWithPinyin } from './pinyin.ts';

export async function searchLocalNotes(
  store: WebNoteStore,
  notes: NoteView[],
  query: string,
): Promise<Array<{ note: NoteView; score: number }>> {
  const direct = await store.searchNotes(query);
  if (!hasPinyinQuery(query)) return direct;
  const table = await loadPinyinTable();
  if (!table) return direct;
  return searchWithPinyin(notes, direct, query, table);
}
