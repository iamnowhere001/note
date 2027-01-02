import { describe, expect, it } from 'vitest';
import { SYNC_BACKOFF_CAP_MS, SYNC_POLL_MS, nextSyncDelay } from './syncBackoff.ts';

describe('同步失败退避（M196-01）', () => {
  it('健康态固定 15s 轮询，不受随机数影响', () => {
    expect(nextSyncDelay(0, () => 0)).toBe(SYNC_POLL_MS);
    expect(nextSyncDelay(-1, () => 1)).toBe(SYNC_POLL_MS);
  });

  it('连续失败按 15s → 30s → 60s → 120s 递增并带 ±15% 抖动', () => {
    const cases: Array<[number, number]> = [
      [1, 15_000],
      [2, 30_000],
      [3, 60_000],
      [4, 120_000],
    ];
    for (const [failures, base] of cases) {
      const low = nextSyncDelay(failures, () => 0);
      const mid = nextSyncDelay(failures, () => 0.5);
      const high = nextSyncDelay(failures, () => 1);
      expect(mid).toBe(base);
      expect(low).toBe(Math.round(base * 0.85));
      expect(high).toBeLessThanOrEqual(SYNC_BACKOFF_CAP_MS);
      expect(high).toBeGreaterThanOrEqual(mid);
      expect(low).toBeLessThan(mid);
    }
  });

  it('继续失败封顶 120s；成功（failures 归零）后回到 15s', () => {
    expect(nextSyncDelay(5, () => 0.5)).toBe(120_000);
    expect(nextSyncDelay(99, () => 0.5)).toBe(120_000);
    expect(nextSyncDelay(9, () => 1)).toBe(SYNC_BACKOFF_CAP_MS);
    expect(nextSyncDelay(5, () => 0)).toBe(Math.round(120_000 * 0.85));
    expect(nextSyncDelay(0)).toBe(15_000);
  });
});
