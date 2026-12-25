/**
 * 异步只读资源加载 hook（M92-04）：按 deps 重新加载，加载中重置为 fallback 并标记 loading，
 * 被新请求取代 / 依赖变化 / 卸载后的过期结果一律丢弃；失败（含同步抛错）只结束 loading。
 */
import { useEffect, useRef, useState } from 'react';

export interface LatestGuard {
  /** 开始一次新请求；返回的检查函数在被新请求取代或撤销后变为 false */
  next(): () => boolean;
}

/** 「只认最新一次请求」守卫（纯逻辑可单测） */
export function createLatestGuard(): LatestGuard {
  let seq = 0;
  return {
    next() {
      const id = ++seq;
      return () => id === seq;
    },
  };
}

export interface AsyncResource<T> {
  data: T;
  loading: boolean;
}

export interface AsyncResourceOptions {
  /** 为 false 时不加载，并把结果清空为 fallback()、结束 loading（默认 true） */
  enabled?: boolean;
}

export function useAsyncResource<T>(
  load: () => Promise<T> | T,
  deps: readonly unknown[],
  fallback: () => T,
  options: AsyncResourceOptions = {},
): AsyncResource<T> {
  const enabled = options.enabled ?? true;
  const [data, setData] = useState<T>(fallback);
  const [loading, setLoading] = useState(false);
  const [guard] = useState(createLatestGuard);
  const loadRef = useRef(load);
  loadRef.current = load;
  const fallbackRef = useRef(fallback);
  fallbackRef.current = fallback;

  useEffect(() => {
    if (!enabled) {
      guard.next(); // 丢弃可能在途的旧结果
      setData(fallbackRef.current());
      setLoading(false);
      return;
    }
    const isLatest = guard.next();
    setLoading(true);
    setData(fallbackRef.current());
    let request: Promise<T>;
    try {
      request = Promise.resolve(loadRef.current());
    } catch (error) {
      request = Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
    void request
      .then((value) => {
        if (!isLatest()) return;
        setData(() => value);
        setLoading(false);
      })
      .catch(() => {
        if (isLatest()) setLoading(false);
      });
    return () => {
      guard.next();
    };
    // 由调用方按 deps 声明何时重新加载
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, guard, ...deps]);

  return { data, loading };
}