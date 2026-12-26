/** 路由 → 可预取视图映射（M100-02）：路由切换先备分块与启动深链并行预载共用；非懒加载路由返回 null。 */
import type { PrefetchableView } from './lazyViews.ts';
import type { Route } from './router.ts';

const ROUTE_VIEWS: Partial<Record<Route['view'], PrefetchableView>> = {
  review: 'review',
  weekly: 'weekly',
  random: 'random',
  map: 'map',
  learn: 'learn',
  stats: 'stats',
  docs: 'docs',
  trash: 'trash',
  settings: 'settings',
  conflicts: 'conflicts',
  capsules: 'capsules',
  onthisday: 'onthisday',
};

export function viewIdForRoute(route: Route): PrefetchableView | null {
  return ROUTE_VIEWS[route.view] ?? null;
}