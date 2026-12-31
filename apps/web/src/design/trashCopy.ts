/** 回收站文案（M44-01 / ADR-0029）：并入 copy.ts 的 COPY，键名不变 */
export const TRASH_COPY = {
  restore: '恢复',
  deleteForever: '彻底删除',
  confirmDeleteForever: '彻底删除后不可恢复，确定吗？',
  confirmDeleteYes: '确认彻底删除',
  trashClear: '清空回收站',
  trashClearYes: '确认清空',
  trashClearCancel: '先不清理',
  trashDeletedPrefix: '删除于',
  trashMenuLabel: '回收站笔记操作',
  trashExpired: '已到期，等待清理',
  trashEmpty: '回收站是空的。',
  trashEmptyHint: '删掉的笔记、知识库与文档会先来到这里，30 天内都可以恢复。',
  trashSub: '删掉的笔记、知识库与文档会先来到这里，30 天内都可以恢复，到期自动清理。',
  trashNotesSection: '笔记',
  trashRestoredRemote: '这条笔记已在另一台设备恢复，已放回时间线。',
  trashPurgeUnsupported: '当前服务器版本暂不支持立即彻底删除，笔记已放回回收站；升级服务器后可再试。',
} as const;
