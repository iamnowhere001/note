/** 平滑回到页面顶部；系统开启「减少动态效果」时瞬时完成 */
export function scrollPageTop(): void {
  const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
}