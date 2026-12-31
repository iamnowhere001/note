/** hash 路由 hook（M95-01 / M100-02 / M184-01）：更新放进 startTransition，并先等目标视图分块就绪再提交——
 * 新挂载的 Suspense 边界在分块未就绪时会按约 300ms 节流重试（设置弹窗冷开 305ms）；先备好分块后同步渲染即无额外等待。
 * 分块加载期间保留旧页面，序号丢弃过期切换；加载失败仍回落提交，由视图 Suspense 兜底。
 * 顶层视图切换（M184-01）走 View Transitions：旧页与新页交叉淡出；不支持或减少动效时退回过渡更新 + 轻淡入。 */
import { startTransition, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { flushSync } from 'react-dom';
import { isViewLoaded, preloadView } from './lazyViews.ts';
import { viewIdForRoute } from './routeView.ts';
import { parseHash, type Route } from './router.ts';
import { prefersReducedMotion, shouldAnimateRoute, supportsViewTransition } from './viewTransition.ts';

export function useHashRoute(onRouteChange?: () => void): [Route, Dispatch<SetStateAction<Route>>] {
  const [route, setRoute] = useState<Route>(() => parseHash(location.hash));
  const changeRef = useRef(onRouteChange);
  changeRef.current = onRouteChange;
  const routeRef = useRef(route);
  routeRef.current = route;
  useEffect(() => {
    let seq = 0;
    const commit = (next: Route, token: number) => {
      if (token !== seq) return;
      const apply = () => {
        setRoute(next);
        changeRef.current?.();
      };
      // 顶层视图切换：包进 View Transitions（回调内同步提交，浏览器负责旧→新交叉淡出）
      if (shouldAnimateRoute(routeRef.current, next) && supportsViewTransition() && !prefersReducedMotion()) {
        try {
          // 转场的更新回调是延后到下一帧才执行的：期间若又来了新路由（token 过期），不能再把旧路由提交上去
          let transition: ReturnType<typeof document.startViewTransition> | null = null;
          transition = document.startViewTransition(() => {
            if (token !== seq) {
              transition?.skipTransition();
              return;
            }
            flushSync(apply);
          });
          // 快速连续切换时新转场会跳过旧转场（AbortError 属预期）：吞掉拒绝，避免冒成未处理异常
          void transition.finished.catch(() => undefined);
          void transition.ready.catch(() => undefined);
          void transition.updateCallbackDone.catch(() => undefined);
          return;
        } catch {
          // 启动转场失败（例如已有转场在跑）时退回过渡更新
        }
      }
      startTransition(apply);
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
