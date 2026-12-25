import { createElement, type ReactElement, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { createLazyView } from './lazyView.ts';

interface DemoProps {
  label: string;
}

type DemoModule = { default: (props: DemoProps) => ReactNode };

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function Demo({ label }: DemoProps): ReactNode {
  return createElement('span', null, label);
}

describe('可预取懒加载视图', () => {
  it('未加载时渲染抛加载 Promise，加载完成后同步渲染不再挂起', async () => {
    const gate = deferred<DemoModule>();
    const loader = vi.fn<() => Promise<DemoModule>>(() => gate.promise);
    const entry = createLazyView(loader, 'Demo');

    expect(entry.isLoaded()).toBe(false);
    let thrown: unknown;
    try {
      entry.View({ label: '纸' });
    } catch (err) {
      thrown = err;
    }
    expect(thrown).toBeInstanceOf(Promise);
    expect(loader).toHaveBeenCalledTimes(1);

    gate.resolve({ default: Demo });
    await thrown;
    expect(entry.isLoaded()).toBe(true);
    const el: ReactElement = entry.View({ label: '纸' });
    expect(el.type).toBe(Demo);
    expect(el.props).toEqual({ label: '纸' });
  });

  it('预取与挂起共用同一次加载：重复预取不重复请求模块', async () => {
    const gate = deferred<DemoModule>();
    const loader = vi.fn<() => Promise<DemoModule>>(() => gate.promise);
    const entry = createLazyView(loader);

    const first = entry.preload();
    const second = entry.preload();
    expect(first).toBe(second);
    expect(loader).toHaveBeenCalledTimes(1);

    gate.resolve({ default: Demo });
    await first;
    expect(entry.isLoaded()).toBe(true);
    await expect(entry.preload()).resolves.toBeUndefined();
    expect(loader).toHaveBeenCalledTimes(1);
    expect(entry.View({ label: 'a' }).type).toBe(Demo);
  });

  it('加载失败后再次预取会重试，成功后恢复同步渲染', async () => {
    const loader = vi
      .fn<() => Promise<DemoModule>>()
      .mockRejectedValueOnce(new Error('分块读取失败'))
      .mockResolvedValueOnce({ default: Demo });
    const entry = createLazyView(loader);

    await expect(entry.preload()).rejects.toThrow('分块读取失败');
    expect(entry.isLoaded()).toBe(false);
    expect(loader).toHaveBeenCalledTimes(1);

    await expect(entry.preload()).resolves.toBeUndefined();
    expect(entry.isLoaded()).toBe(true);
    expect(loader).toHaveBeenCalledTimes(2);
    expect(entry.View({ label: 'b' }).type).toBe(Demo);
  });

  it('失败后的挂起渲染把错误抛给 React（不无限重试）', async () => {
    const loader = vi.fn<() => Promise<DemoModule>>().mockRejectedValue(new Error('分块不存在'));
    const entry = createLazyView(loader);

    let thrown: unknown;
    try {
      entry.View({ label: 'c' });
    } catch (err) {
      thrown = err;
    }
    await expect(thrown as Promise<void>).rejects.toThrow('分块不存在');

    expect(() => entry.View({ label: 'c' })).toThrow('分块不存在');
    expect(loader).toHaveBeenCalledTimes(1);
  });
});