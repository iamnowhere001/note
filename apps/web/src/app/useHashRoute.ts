/** hash 路由 hook（M95-01 / M100-02）：更新放进 startTransition，并先等目标视图分块就绪再提交——
 * 新挂载的 Suspense 边界在分块未就绪时会按约 300ms 节流重试（设置弹窗冷开 305ms）；先备好分块后同步渲染即无额外等待。
 * 分块加载期间保留旧页面，序号丢弃过期切换；加载失败仍回落提交，由视图 Suspense 兜底。 */
import { startTransition, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { isViewLoaded, preloadView } from './lazyViews.ts';
import { viewIdForRoute } from './routeView.ts';
import { parseHash, type Route } from './router.ts';

export function useHashRoute(onRouteChange?: () => void): [Route, Dispatch<SetStateAction<Route>>] {
  const [route, setRoute] = useState<Route>(() => parseHash(location.hash));
  const changeRef = useRef(onRouteChange);
  changeRef.current = onRouteChange;
  useEffect(() => {
    let seq = 0;
    const commit = (next: Route, token: number) => {
      if (token !== seq) return;
      startTransition(() => {
        setRoute(next);
        changeRef.current?.();
      });
    };
    const onChange = () => {
      const token = (seq += 1);
      const next = parseHash(location.hash);
      const viewId = viewIdForRoute(next);
      if (viewId === null || isViewLoaded(viewId)) {
        commit(next, token);
        return;
      }
      void preloadView(viewId).then(() => commit(next, token));
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return [route, setRoute];
}