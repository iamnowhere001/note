import { afterEach, describe, expect, it, vi } from 'vitest';
import { consumeComposeOpen, requestComposeOpen, resetComposeOpenBus, subscribeComposeOpen } from './composeOpenBus.ts';

afterEach(() => {
  resetComposeOpenBus();
});

describe('Android「写一条」快捷方式请求打开输入面板（M185-05）', () => {
  it('没有订阅者时挂起请求，输入坞挂载后 consume 取走一次即清空', () => {
    expect(consumeComposeOpen()).toBe(false);
    requestComposeOpen();
    expect(consumeComposeOpen()).toBe(true);
    expect(consumeComposeOpen()).toBe(false);
  });

  it('已挂载的输入坞收到订阅通知；退订后不再通知', () => {
    const listener = vi.fn();
    const stop = subscribeComposeOpen(listener);
    requestComposeOpen();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(consumeComposeOpen()).toBe(true);
    stop();
    requestComposeOpen();
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
