/** 共享 IntersectionObserver（M186-01）：Android 卡片靠近视口才实测溢出，避免首屏 60 张卡片逐一强制回流。
 *  单个观察器服务全部卡片，靠近一次（rootMargin 400px）即触发并解除观察。 */
const pending = new Map<Element, () => void>();
let observer: IntersectionObserver | null = null;

function ensureObserver(): IntersectionObserver | null {
  if (typeof IntersectionObserver === 'undefined') return null;
  if (observer) return observer;
  observer = new IntersectionObserver(
    (entries) => {
      const io = observer;
      let fired = false;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const cb = pending.get(entry.target);
        if (!cb) continue;
        pending.delete(entry.target);
        io?.unobserve(entry.target);
        fired = true;
        cb();
      }
      if (fired && pending.size === 0 && observer === io) {
        io?.disconnect();
        observer = null;
      }
    },
    { rootMargin: '400px 0px' },
  );
  return observer;
}

/** 观察元素靠近视口（或周边 400px）一次；返回取消函数。无 IntersectionObserver 时立即回调。 */
export function observeNearViewport(el: Element, onNear: () => void): () => void {
  const io = ensureObserver();
  if (!io) {
    onNear();
    return () => undefined;
  }
  pending.set(el, onNear);
  io.observe(el);
  return () => {
    if (!pending.delete(el)) return;
    io.unobserve(el);
    if (pending.size === 0 && observer === io) {
      io.disconnect();
      observer = null;
    }
  };
}

/** 测试用：断开共享观察器并清空待观察队列 */
export function resetNearViewportObserver(): void {
  observer?.disconnect();
  observer = null;
  pending.clear();
}
