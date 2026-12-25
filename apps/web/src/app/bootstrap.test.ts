import { describe, expect, it } from 'vitest';
import { initialPoolEntries, requestPrimaryLock, supportsOpfsSahpool, type PrimaryLockPort } from './bootstrap.ts';

/** 内存版 Web Locks：独占 + 排队；回调返回的 Promise 结束即释放锁（与浏览器语义一致）。 */
function fakeLockPort(): PrimaryLockPort {
  const queue: Array<() => void> = [];
  let held = false;
  const grant = (cb: (lock: object | null) => Promise<unknown> | unknown): Promise<unknown> => {
    held = true;
    return Promise.resolve()
      .then(() => cb({}))
      .finally(() => {
        held = false;
        queue.shift()?.();
      });
  };
  return {
    request(_name, options, cb) {
      if (!held) return grant(cb);
      if (options.ifAvailable) return Promise.resolve().then(() => cb(null));
      return new Promise((resolve) => {
        queue.push(() => {
          void grant(cb).then(resolve);
        });
      });
    },
  };
}

describe('Web 本地库启动辅助', () => {
  it('按 storage.estimate 剩余配额给出 sahpool 文件槽位数（4–8）', () => {
    expect(initialPoolEntries(undefined)).toBe(4);
    expect(initialPoolEntries({ quota: 100 * 1024 * 1024, usage: 0 })).toBe(6);
    expect(initialPoolEntries({ quota: 1024 * 1024 * 1024, usage: 100 * 1024 * 1024 })).toBe(8);
    expect(initialPoolEntries({ quota: 10 * 1024 * 1024, usage: 0 })).toBe(4);
  });

  it('Node 环境没有 OPFS/Web Locks 时明确判定不支持', () => {
    expect(supportsOpfsSahpool()).toBe(false);
  });

  it('锁空闲时直接取得主锁，不触发等待回调', async () => {
    const locks = fakeLockPort();
    let waiting = 0;
    const only = requestPrimaryLock(() => {
      waiting += 1;
    }, locks);
    await only.acquired;
    await new Promise((r) => setTimeout(r, 0));
    expect(waiting).toBe(0);
    only.release();
  });

  it('同时打开两个标签页时，后到者立刻收到等待回调，主标签释放后接管', async () => {
    const locks = fakeLockPort();
    const primary = requestPrimaryLock(undefined, locks);
    await primary.acquired;

    let waiting = 0;
    const secondary = requestPrimaryLock(() => {
      waiting += 1;
    }, locks);
    let secondaryReady = false;
    void secondary.acquired.then(() => {
      secondaryReady = true;
    });

    await new Promise((r) => setTimeout(r, 0));
    expect(waiting).toBe(1);
    expect(secondaryReady).toBe(false);

    primary.release();
    await secondary.acquired;
    expect(secondaryReady).toBe(true);
    secondary.release();
  });
});
