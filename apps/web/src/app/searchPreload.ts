/** 搜索浮层加载与空闲预取（M154-01）：⌘K 打开后立刻聚焦输入框，不让先敲的字落空。 */

/** 唯一的动态加载入口：AppOverlays 的 lazy 与空闲预取共用，命中同一分块缓存 */
export function loadSearchOverlay() {
  return import('../components/shell/SearchOverlay.tsx');
}

/** 只加载一次：并发 / 重复调用复用同一个 Promise；失败不缓存，下次调用重新加载 */
export function createOncePreloader(load: () => Promise<unknown>): () => Promise<unknown> {
  let pending: Promise<unknown> | null = null;
  return () => {
    if (!pending) {
      pending = load().catch((err: unknown) => {
        pending = null;
        throw err;
      });
    }
    return pending;
  };
}

export const preloadSearchOverlay = createOncePreloader(loadSearchOverlay);