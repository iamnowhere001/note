/** 回收站到期计算（M6-08）：与 Worker 维护任务同样的 30 天保留期。 */
export const TRASH_RETENTION_DAYS = 30;
export const TRASH_TTL_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface TrashStatus {
  /** 到期时间戳（deletedAt + 30 天） */
  expiresAt: number;
  /** 距离到期的剩余天数（向上取整；已到期为 0） */
  daysLeft: number;
  expired: boolean;
}

export function trashStatus(deletedAt: number | null, now: number): TrashStatus | null {
  if (deletedAt === null) return null;
  const expiresAt = deletedAt + TRASH_TTL_MS;
  if (now >= expiresAt) return { expiresAt, daysLeft: 0, expired: true };
  // 页面时钟每 60 秒刷新一次，刚删除时 now 可能略早于 deletedAt；剩余天数封顶 30 天
  const daysLeft = Math.min(TRASH_RETENTION_DAYS, Math.ceil((expiresAt - now) / DAY_MS));
  return { expiresAt, daysLeft, expired: false };
}
