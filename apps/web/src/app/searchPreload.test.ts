import { describe, expect, it, vi } from 'vitest';
import { createOncePreloader } from './searchPreload.ts';

describe('搜索浮层预取', () => {
  it('重复 / 并发调用只加载一次，复用同一个 Promise', async () => {
    const load = vi.fn(() => Promise.resolve({ ok: true }));
    const preload = createOncePreloader(load);
    const a = preload();
    const b = preload();
    expect(a).toBe(b);
    await expect(a).resolves.toEqual({ ok: true });
    await preload();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('加载失败不缓存：下一次调用重新加载', async () => {
    const load = vi
      .fn<() => Promise<unknown>>()
      .mockRejectedValueOnce(new Error('chunk failed'))
      .mockResolvedValueOnce({ ok: true });
    const preload = createOncePreloader(load);
    await expect(preload()).rejects.toThrow('chunk failed');
    await expect(preload()).resolves.toEqual({ ok: true });
    expect(load).toHaveBeenCalledTimes(2);
  });
});