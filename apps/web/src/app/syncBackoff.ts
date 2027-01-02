/** 同步失败退避（M196-01）：健康轮询 15s；失败后 15s → 30s → 60s → 120s，带 ±15% 抖动并封顶 120s。 */
export const SYNC_POLL_MS = 15_000;
export const SYNC_BACKOFF_STEPS_MS = [15_000, 30_000, 60_000, 120_000] as const;
export const SYNC_BACKOFF_CAP_MS = SYNC_BACKOFF_STEPS_MS[SYNC_BACKOFF_STEPS_MS.length - 1]!;
export const SYNC_BACKOFF_JITTER = 0.15;

/** 纯函数：第 `failures` 次连续失败后的下一次自动重试等待（ms）；0 表示健康态固定轮询间隔 */
export function nextSyncDelay(failures: number, random: () => number = Math.random): number {
  if (failures <= 0) return SYNC_POLL_MS;
  const index = Math.min(failures - 1, SYNC_BACKOFF_STEPS_MS.length - 1);
  const base = SYNC_BACKOFF_STEPS_MS[index]!;
  const jitter = 1 + (random() * 2 - 1) * SYNC_BACKOFF_JITTER;
  return Math.min(SYNC_BACKOFF_CAP_MS, Math.round(base * jitter));
}
