/** 相关笔记弹窗专属文案与模板（并入 copy.ts 的 COPY，避免 copy.ts 触达 600 行红线） */
export const RELATED_COPY = {
    relatedSparkHint: '打开相关笔记：左边是本笔记，右边是它想起的几条，都能直接编辑',
  relatedDialogTitle: '相关笔记',
  relatedDialogSub: '把这一条和它想起的几条放在一起，两边都能直接编辑；全部在本机计算，不上传。',
  relatedPaneCurrent: '本笔记',
  relatedPaneRelated: '相关笔记',
  relatedBack: '返回上一条',
  relatedBackHint: '回到刚才看的那条笔记',
  relatedLocate: '在时间线中查看',
  relatedPromote: '看看它想起了谁',
  relatedPromoteHint: '切换为当前笔记，从它继续联想',
  relatedSortHint: '按相近程度排序',
  relatedEmptyHint: '当另一条笔记和这条写到相近的词句或主题时，会出现在这里。全部在本机计算，不会上传，也不会自动改标签或摘要。',
  relatedMatchHint: '相关度按两条笔记的文字相近程度在本机算出，只作线索',
  relatedCluesLabel: '共同线索',
  relatedClueChipHint: '两条笔记里都写到了这段文字',
} as const;

export function relatedCountLabel(count: number): string {
  return `${count} 条`;
}

/** 相关度：余弦相似度（0–1）×100 四舍五入，与随机漫步同一把尺 */
export function relatedPercentLabel(percent: number): string {
  return `相关度 ${percent}%`;
}

export function relatedSharedTagTitle(name: string): string {
  return `共同标签 #${name}`;
}