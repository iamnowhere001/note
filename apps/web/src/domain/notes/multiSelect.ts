/** 笔记多选纯逻辑（全部笔记页与标签页共用）：可见列表顺序内的选中项、单项切换、复制文本拼接 */
import { richToPlain } from '../rich/richText.ts';

export interface SelectableNote {
  id: string;
  content: string;
}

/** 只保留当前可见列表里的选中 id，顺序跟随列表 */
export function listedSelectedIds(listedIds: readonly string[], selected: ReadonlySet<string>): string[] {
  return listedIds.filter((id) => selected.has(id));
}

/** 单项切换：已选则取消，未选则加入（不改原集合） */
export function nextSelection(current: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(current);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

/** 选中笔记正文按可见顺序拼接（富文本转纯文本、去空行间以空行分隔） */
export function selectionCopyText(notes: readonly SelectableNote[], ids: readonly string[]): string {
  const byId = new Map(notes.map((n) => [n.id, n] as const));
  return ids
    .map((id) => byId.get(id))
    .filter((n): n is SelectableNote => n !== undefined)
    .map((n) => richToPlain(n.content).trim())
    .filter((s) => s.length > 0)
    .join('\n\n');
}
