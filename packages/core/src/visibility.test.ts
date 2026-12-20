import { describe, expect, it } from 'vitest';
import { isSealed, isUnlocked, mergeUnlockAt, unlockAtOf } from './visibility.ts';

describe('时间胶囊可见性（M8-02）', () => {
  it('无 unlockAt 或已到期可见；未来 unlockAt 封存', () => {
    expect(unlockAtOf({})).toBeNull();
    expect(isUnlocked({}, 100)).toBe(true);
    expect(isUnlocked({ unlockAt: null }, 100)).toBe(true);
    expect(isUnlocked({ unlockAt: 100 }, 100)).toBe(true);
    expect(isUnlocked({ unlockAt: 101 }, 100)).toBe(false);
    expect(isSealed({ unlockAt: 101 }, 100)).toBe(true);
    expect(isSealed({ unlockAt: 99 }, 100)).toBe(false);
  });

  it('unlockAt 合并：单边改动取改动方；双方都改且不同取较晚（null 视为无约束）', () => {
    expect(mergeUnlockAt(10, 20, 10)).toBe(20);
    expect(mergeUnlockAt(10, 10, 20)).toBe(20);
    expect(mergeUnlockAt(10, 20, 20)).toBe(20);
    expect(mergeUnlockAt(10, 30, 20)).toBe(30);
    expect(mergeUnlockAt(10, null, 20)).toBe(20);
    expect(mergeUnlockAt(10, 30, null)).toBe(30);
    expect(mergeUnlockAt(10, null, null)).toBeNull();
  });
});
