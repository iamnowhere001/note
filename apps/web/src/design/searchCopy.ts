/** 搜索 / 标签相关文案模板（由 copy.ts 再导出；纯函数，不反向引用 COPY）。 */

/** 搜索零结果：把当前查询写成一张新卡片（只带纯文字，不含 has:/is:/after: 语法） */
export function searchRecoverWrite(query: string): string {
  return `用「${query}」写一张`;
}

/** 搜索零结果「翻一张旧笺」（M173-03 / 提案 E）文案：与桌边旧笺同一套动作词 */
export const SEARCH_OLD_COPY = {
  label: '翻到的旧笺',
  read: '读一读',
  reply: '写一句',
  shuffle: '换一张',
  replyDone: '已记下，留在你的时间线里了。',
} as const;

/** 标签 / 主题 chips 上的标签文字 */
export function searchTagChip(name: string): string {
  return `#${name}`;
}

/** 最近搜索词条的移除按钮可访问名（含词条原文，读屏知道删的是哪一条） */
export function searchRecentRemove(query: string): string {
  return `移除最近搜索「${query}」`;
}

export function tagSearchCount(count: number): string {
  return `找到 ${count} 个标签`;
}

export function tagCountLabel(count: number): string {
  return `共 ${count} 个标签`;
}

export function tagSortMoved(name: string, index: number): string {
  return `已将 ${name} 移到第 ${index} 位`;
}

export function notesMovedToTrash(count: number): string {
  return `已移入回收站 ${count} 条笔记`;
}
