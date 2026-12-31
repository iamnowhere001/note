/** 路由切换转场（M184-01）：顶层视图切换时用 View Transitions 做新旧交叉淡出；同页筛选 / 标签↔标签 / 设置浮层不触发。 */
import { remountKeyOf, type Route } from './router.ts';

/** 浏览器是否支持 View Transitions API（不支持时退回 startTransition + 轻淡入） */
export function supportsViewTransition(
  doc: Document | undefined = typeof document === 'undefined' ? undefined : document,
): boolean {
  return typeof doc?.startViewTransition === 'function';
}

/** 系统是否开启「减少动态效果」 */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * 该路由切换是否需要重挂视图并播放转场：
 * 顶层视图切换 / 换周 / 换讲次为 true；
 * 首页内日期与分类筛选、标签↔标签、设置浮层开合（覆盖层，底下的视图不变）为 false。
 * 知识库路由不参与：文档页自己的阅读位置恢复在挂载后的 rAF 里滚动，而转场期间滚动事件会推迟到转场结束才派发，
 * 两者叠加会漏记阅读位置；知识库保留同步提交 + 120ms 轻淡入。
 */
export function shouldAnimateRoute(prev: Route, next: Route): boolean {
  if (prev.view === 'settings' || next.view === 'settings') return false;
  if (prev.view === 'docs' || next.view === 'docs') return false;
  return remountKeyOf(prev) !== remountKeyOf(next);
}
