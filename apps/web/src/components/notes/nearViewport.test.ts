import { afterEach, describe, expect, it, vi } from 'vitest';
import { observeNearViewport, resetNearViewportObserver } from './nearViewport.ts';

class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];
  readonly observed = new Set<Element>();
  readonly options: IntersectionObserverInit | undefined;
  readonly callback: IntersectionObserverCallback;
  disconnected = false;
  constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    this.callback = callback;
    this.options = options;
    FakeIntersectionObserver.instances.push(this);
  }
  observe(el: Element) {
    this.observed.add(el);
  }
  unobserve(el: Element) {
    this.observed.delete(el);
  }
  disconnect() {
    this.disconnected = true;
    this.observed.clear();
  }
  trigger(target: Element, isIntersecting: boolean) {
    this.callback([{ target, isIntersecting } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
  }
}

function installFake() {
  FakeIntersectionObserver.instances = [];
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver as unknown as typeof IntersectionObserver);
}

afterEach(() => {
  resetNearViewportObserver();
  vi.unstubAllGlobals();
});

describe('共享靠近视口观察器（M186-01）', () => {
  it('全部卡片共用一个观察器（rootMargin 400px），交叉触发一次后解除观察', () => {
    installFake();
    const a = {} as Element;
    const b = {} as Element;
    const ca = vi.fn();
    const cb = vi.fn();
    observeNearViewport(a, ca);
    observeNearViewport(b, cb);
    expect(FakeIntersectionObserver.instances).toHaveLength(1);
    const io = FakeIntersectionObserver.instances[0]!;
    expect(io.options?.rootMargin).toBe('400px 0px');
    expect(io.observed.size).toBe(2);

    io.trigger(a, false);
    expect(ca).not.toHaveBeenCalled();
    io.trigger(a, true);
    expect(ca).toHaveBeenCalledTimes(1);
    expect(io.observed.has(a)).toBe(false);
    expect(io.observed.has(b)).toBe(true);

    // 已触发的元素再次进入不会重复执行
    io.trigger(a, true);
    expect(ca).toHaveBeenCalledTimes(1);

    io.trigger(b, true);
    expect(cb).toHaveBeenCalledTimes(1);
    expect(io.observed.size).toBe(0);
    expect(io.disconnected).toBe(true);
  });

  it('取消观察后不再触发；全部取消后观察器释放，下次重新创建', () => {
    installFake();
    const a = {} as Element;
    const cb = vi.fn();
    const cancel = observeNearViewport(a, cb);
    const first = FakeIntersectionObserver.instances[0]!;
    cancel();
    expect(first.observed.size).toBe(0);
    expect(first.disconnected).toBe(true);
    first.trigger(a, true);
    expect(cb).not.toHaveBeenCalled();

    observeNearViewport(a, cb);
    expect(FakeIntersectionObserver.instances).toHaveLength(2);
  });

  it('环境不支持 IntersectionObserver 时立即回调且可安全取消', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    const cb = vi.fn();
    const cancel = observeNearViewport({} as Element, cb);
    expect(cb).toHaveBeenCalledTimes(1);
    expect(() => cancel()).not.toThrow();
  });
});
