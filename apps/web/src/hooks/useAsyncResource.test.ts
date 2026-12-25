import { describe, expect, it } from 'vitest';
import { createLatestGuard } from './useAsyncResource.ts';

describe('useAsyncResource 最新请求守卫', () => {
  it('只有最新一次请求仍有效；被新请求或撤销取代后立即失效', () => {
    const guard = createLatestGuard();
    const first = guard.next();
    expect(first()).toBe(true);

    const second = guard.next();
    expect(first()).toBe(false);
    expect(second()).toBe(true);

    guard.next(); // 撤销当前请求（如卸载/依赖变化）
    expect(second()).toBe(false);
  });

  it('不同守卫互相独立', () => {
    const a = createLatestGuard();
    const b = createLatestGuard();
    const isLatestA = a.next();
    b.next();
    expect(isLatestA()).toBe(true);
  });
});