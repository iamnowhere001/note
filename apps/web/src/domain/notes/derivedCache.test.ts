import { describe, expect, it, vi } from 'vitest';
import { clearMemoFor, memoByNotes } from './derivedCache.ts';

describe('按笔记快照的派生缓存（M95-02）', () => {
  it('同一快照同一键只计算一次，重复调用返回同一结果', () => {
    const notes = [{ id: 'a' }];
    clearMemoFor(notes);
    const compute = vi.fn(() => ({ value: 1 }));
    const first = memoByNotes(notes, 'k', compute);
    const second = memoByNotes(notes, 'k', compute);
    expect(second).toBe(first);
    expect(compute).toHaveBeenCalledTimes(1);
  });

  it('不同键、内容相同但换了数组的新快照各自计算', () => {
    const a = [{ id: 'a' }];
    const b = [{ id: 'a' }];
    clearMemoFor(a);
    clearMemoFor(b);
    const compute = vi.fn((tag: string) => ({ tag }));
    expect(memoByNotes(a, 'k1', () => compute('a-k1'))).toEqual({ tag: 'a-k1' });
    expect(memoByNotes(a, 'k2', () => compute('a-k2'))).toEqual({ tag: 'a-k2' });
    expect(memoByNotes(b, 'k1', () => compute('b-k1'))).toEqual({ tag: 'b-k1' });
    expect(compute).toHaveBeenCalledTimes(3);
  });

  it('同一快照的键超过上限时淘汰最旧项，最近项仍命中', () => {
    const notes = [{ id: 'x' }];
    clearMemoFor(notes);
    for (let i = 0; i < 24; i += 1) memoByNotes(notes, `k${i}`, () => i);
    memoByNotes(notes, 'k24', () => 24);
    const recomputeOld = vi.fn(() => 999);
    expect(memoByNotes(notes, 'k0', recomputeOld)).toBe(999);
    expect(recomputeOld).toHaveBeenCalledTimes(1);
    const recent = vi.fn(() => -1);
    expect(memoByNotes(notes, 'k24', recent)).toBe(24);
    expect(recent).not.toHaveBeenCalled();
  });
});