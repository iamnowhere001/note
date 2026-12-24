/** 标签删除相关文案（M62-01）：并入 copy.ts 的 COPY，模板随 copy.ts 再导出 */

export const TAG_DELETE_COPY = {
  tagDeleteRemoveOnly: '仅删除标签',
  tagDeleteWithNotes: '删除标签和笔记',
  tagRemoveTitle: '从笔记中移除标签',
  tagRemoveConfirm: '确定移除',
  tagDeleteNotesTitle: '删除标签和笔记',
  tagDeleteNotesConfirm: '确定删除',
} as const;

export function tagRemoveHint(name: string): string {
  return `从所有笔记中移除 #${name}`;
}

export function tagDeleteNotesHint(name: string, count: number): string {
  return `删除 #${name} 及此标签下的 ${count} 条笔记`;
}

export function tagDeleteNotesToast(count: number): string {
  return `已删除标签，${count} 条笔记移入回收站`;
}
