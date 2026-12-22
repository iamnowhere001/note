/** 更新日志专属文案（设置 → 更新日志）：独立成文件，避免 settingsCopy.ts 超过 600 行 */
export const CHANGELOG_COPY = {
  moreClose: '收起完整变更',
} as const;

/** 展开完整条目按钮文案（带条目数） */
export function changelogMoreLabel(count: number): string {
  return `查看完整变更（${count} 项）`;
}
