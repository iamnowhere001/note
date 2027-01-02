/** Android 下拉同步纯函数（M197-01）：越过阈值才触发，阻尼后的位移用于指示条位置。 */
export const PULL_SYNC_TRIGGER_PX = 64;
export const PULL_SYNC_MAX_OFFSET = 96;
export const PULL_SYNC_RESISTANCE = 0.6;

/** 手指下拉原始位移 → 指示条偏移（带阻尼并封顶） */
export function pullSyncOffset(rawDelta: number): number {
  if (!Number.isFinite(rawDelta) || rawDelta <= 0) return 0;
  return Math.min(PULL_SYNC_MAX_OFFSET, Math.round(rawDelta * PULL_SYNC_RESISTANCE));
}

/** 松开时是否触发同步：按原始位移判定，避免阻尼把阈值变相抬高 */
export function shouldTriggerPullSync(rawDelta: number): boolean {
  return Number.isFinite(rawDelta) && rawDelta >= PULL_SYNC_TRIGGER_PX;
}
