/** 时钟夹紧（v3.0 §6.4）：生效创建时间不晚于「接收时间 + 5 分钟」 */

export const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;

export function clampCreatedAt(clientAt: number, now: number, maxSkewMs = MAX_CLOCK_SKEW_MS): number {
  if (!Number.isFinite(clientAt) || clientAt <= 0) return now;
  const t = Math.trunc(clientAt);
  return Math.min(t, now + maxSkewMs);
}

/** 客户端本地时间也走同一规则，保证离线/在线的排序感一致 */
export function normalizeClientCreatedAt(clientAt: number, now: number): number {
  return clampCreatedAt(clientAt, now);
}
