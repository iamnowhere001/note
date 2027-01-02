import { describe, expect, it } from 'vitest';
import { PULL_SYNC_MAX_OFFSET, PULL_SYNC_TRIGGER_PX, pullSyncOffset, shouldTriggerPullSync } from './pullSync.ts';

describe('Android 下拉同步阈值（M197-01）', () => {
  it('偏移：非正数 / 非数值归零，正数带阻尼并封顶', () => {
    expect(pullSyncOffset(0)).toBe(0);
    expect(pullSyncOffset(-10)).toBe(0);
    expect(pullSyncOffset(Number.NaN)).toBe(0);
    expect(pullSyncOffset(50)).toBe(30);
    expect(pullSyncOffset(10_000)).toBe(PULL_SYNC_MAX_OFFSET);
  });

  it('触发：按原始位移达到阈值才算，未达阈值 / 负值不触发', () => {
    expect(shouldTriggerPullSync(PULL_SYNC_TRIGGER_PX - 1)).toBe(false);
    expect(shouldTriggerPullSync(PULL_SYNC_TRIGGER_PX)).toBe(true);
    expect(shouldTriggerPullSync(PULL_SYNC_TRIGGER_PX + 80)).toBe(true);
    expect(shouldTriggerPullSync(-20)).toBe(false);
    expect(shouldTriggerPullSync(Number.NaN)).toBe(false);
  });
});
