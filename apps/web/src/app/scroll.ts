/** 笔记流独立滚动容器（全部笔记 / 标签页）；其余视图仍由页面窗口滚动 */
export function feedScroller(): HTMLElement | null {
  return document.querySelector<HTMLElement>('.feed-scroll');
}

/** 当前主滚动容器：笔记流取 .feed-scroll，其他视图退回 window */
export function activeScrollHost(): HTMLElement | Window {
  return feedScroller() ?? window;
}

export function scrollHostTop(host: HTMLElement | Window): number {
  return host instanceof HTMLElement ? host.scrollTop : window.scrollY;
}

/** 平滑回到滚动容器顶部；系统开启「减少动态效果」时瞬时完成 */
export function scrollPageTop(host: HTMLElement | Window = activeScrollHost()): void {
  const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (host instanceof HTMLElement) host.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  else window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
}
