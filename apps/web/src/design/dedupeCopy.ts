/** 设置 · 笔记去重专属文案与派生（独立小节，避免挤占 settingsCopy 的 600 行红线） */
export const DEDUPE_COPY = {
  settingsSecDedupe: '笔记去重',
  settingsSecDedupeSub: '清理重复导入留下的重复卡片，每组保留一张。',
  dedupeScanGroup: '重复检测',
  dedupeScanning: '正在检查重复卡片…',
  dedupeScanHint: '只比较创建时间与正文，全程在本机完成。',
  dedupeScanFailed: '检查重复卡片失败，请稍后重试。',
  dedupeRetry: '重新检查',
  dedupeSummaryFound: '可清理的重复卡片',
  dedupeSummaryNone: '没有发现重复卡片',
  dedupeSummaryEmptyHint: '重复导入或恢复同一份备份时，创建时间与正文都相同的卡片会在这里被找出来。',
  dedupePreviewLabel: '重复分组预览',
  dedupePreviewTitle: '重复最多的几组',
  dedupePreviewOrder: '按创建时间倒序',
  dedupeActionTitle: '清理重复卡片',
  dedupeActionDesc: '每组保留 1 张，其余移入回收站；可在回收站恢复。',
  dedupeActionButton: '移入回收站',
  dedupeConfirmButton: '确认清理',
  dedupeWorking: '正在清理…',
  dedupeFailed: '去重未完成，请稍后重试。',
  dedupeUndo: '撤销',
  dedupeUndoing: '正在恢复…',
  dedupeUndoMetaDone: '已还原保留卡片的合并信息。',
  dedupeUndoEmpty: '没有可恢复的卡片。',
  dedupeUndoFailed: '撤销未完成，请到回收站手动恢复。',
  dedupeRuleFootnote:
    '判定口径：创建时间相同且正文相同（忽略换行风格与首尾空白）。只检查未删除、无冲突的普通卡片，不含时间胶囊。每组只保留一张卡片，重复卡片中的图片与置顶状态会合并到保留卡片，其余移入回收站；可在回收站恢复。开启同步时，清理结果会在后台同步到云端和其他设备。',
} as const;

export function dedupeCountValue(count: number): string {
  return `${count} 张`;
}

export function dedupeScanMeta(scannedCount: number, groupCount: number): string {
  return groupCount > 0
    ? `已检查 ${scannedCount} 张普通卡片 · 发现 ${groupCount} 组重复`
    : `已检查 ${scannedCount} 张普通卡片，没有发现重复`;
}

export function dedupeGroupChip(groupCount: number): string {
  return `重复 ${groupCount} 组`;
}

export function dedupePendingChip(duplicateCount: number): string {
  return `待清理 ${duplicateCount} 张`;
}

export function dedupeGroupBadge(count: number): string {
  return `×${count}`;
}

/** 每组预览的说明：保留 1 张 · 移入回收站 N 张 · 含 N 张图片 · 置顶 */
export function dedupeGroupMeta(duplicateCount: number, imageCount: number, pinned: boolean): string {
  const parts = ['保留 1 张', `移入回收站 ${duplicateCount} 张`];
  if (imageCount > 0) parts.push(`含 ${imageCount} 张图片`);
  if (pinned) parts.push('置顶');
  return parts.join(' · ');
}

export function dedupePreviewMore(hiddenGroups: number): string {
  return `还有 ${hiddenGroups} 组重复未展开，清理时会一并处理。`;
}

export function dedupeActionLabel(duplicateCount: number): string {
  return `${DEDUPE_COPY.dedupeActionButton}（${duplicateCount} 张）`;
}

export function dedupeConfirmText(duplicateCount: number, groupCount: number): string {
  return `将 ${duplicateCount} 张重复卡片移入回收站？保留 ${groupCount} 组各 1 张，之后可在回收站恢复。`;
}

export function dedupeDoneLabel(removed: number, groupCount: number): string {
  return `已将 ${removed} 张重复卡片移入回收站，保留 ${groupCount} 组各 1 张。`;
}

export function dedupePartialLabel(removed: number): string {
  return `已移入回收站 ${removed} 张，其余未能处理，请稍后重试。`;
}

export function dedupeUndoDoneLabel(restored: number): string {
  return `已恢复 ${restored} 张卡片。`;
}

export function dedupeUndoPartialLabel(restored: number): string {
  return `已恢复 ${restored} 张，其余未能还原，请稍后重试。`;
}
