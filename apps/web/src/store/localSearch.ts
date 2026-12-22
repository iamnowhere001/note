/** 本地搜索统一入口：直接搜索（FTS / 暴力）+ 拼音派生匹配（拼音表按需加载，不占首屏） */
import type { NoteView } from '../domain/notes/view.ts';
import type { WebNoteStore } from './web-store.ts';
import { hasPinyinQuery, loadPinyinTable, searchWithPinyin } from '../domain/search/pinyin.ts';

// 可见卡片 id 集合按 notes 数组身份缓存：输入框每次按键搜索不必重建上万条目的 Set；
// 刷新/写入后 App 会传新的 notes 数组，缓存随之失效。
const visibleIdCache = new WeakMap<NoteView[], Set<string>>();

function visibleIds(notes: NoteView[]): Set<string> {
  const hit = visibleIdCache.get(notes);
  if (hit) return hit;
  const ids = new Set<string>();
  for (const n of notes) if (n.deletedAt === null) ids.add(n.id);
  visibleIdCache.set(notes, ids);
  return ids;
}

export async function searchLocalNotes(
  store: WebNoteStore,
  notes: NoteView[],
  query: string,
): Promise<Array<{ note: NoteView; score: number }>> {
  // 只允许可见卡片：封存胶囊不能经由搜索泄露
  const visible = visibleIds(notes);
  const direct = (await store.searchNotes(query)).filter((r) => visible.has(r.note.id));
  if (!hasPinyinQuery(query)) return direct;
  const table = await loadPinyinTable();
  if (!table) return direct;
  return searchWithPinyin(notes, direct, query, table);
}
