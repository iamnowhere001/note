/** 同步 / 本地写入的运行时提示（界面与 hooks 共用，避免在业务代码里硬编码文案）。 */
export const SYNC_COPY = {
  syncGoneCopy: '这张卡片已在其他设备上被删除并清理；本地修改已保存为冲突副本。',
  syncAuthExpired: '登录已失效，请重新登录',
  syncNetworkRetry: '网络异常，稍后会自动重试',
  localWriteFailed: '本地写入失败，请稍后重试',
} as const;

export function syncInvalidToast(reason: string): string {
  return `有一条修改暂时无法同步到云端：${reason}`;
}
