/**
 * 首屏外内容延迟挂载（M95-03）：先渲染等高占位，进入视口（提前 400px）或首帧后的空闲槽再挂载子树。
 * 页面切换首帧只付首屏成本；下方章节在空闲时补齐，自动化测试与慢环境也有定时兜底（最终一定挂载）。
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** 占位高度（px）：贴近真实内容高度，减少挂载后的滚动位置跳动 */
  minHeight?: number;
  className?: string;
}

type IdleWindow = Window & {
  requestIdleCallback?: (cb: () => void, options?: { timeout: number }) => number;
  cancelIdleCallback?: (id: number) => void;
};

export function DeferMount({ children, minHeight = 320, className }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (shown) return;
    const el = ref.current;
    if (!el) return;
    const show = () => setShown(true);
    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver === 'function') {
      io = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) show();
        },
        { rootMargin: '400px 0px' },
      );
      io.observe(el);
    }
    const w = window as IdleWindow;
    let idleId: number | null = null;
    let timer: number | null = null;
    if (typeof w.requestIdleCallback === 'function') idleId = w.requestIdleCallback(show, { timeout: 1800 });
    else timer = window.setTimeout(show, 80);
    return () => {
      io?.disconnect();
      if (idleId !== null) w.cancelIdleCallback?.(idleId);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [shown]);

  if (shown) return <>{children}</>;
  return <div ref={ref} className={className} style={{ minHeight }} aria-hidden="true" />;
}