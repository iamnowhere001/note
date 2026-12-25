/** hash 路由 hook（M95-01）：hashchange 更新放进 startTransition——新视图分块未就绪时保留旧页面，不闪占位、不触发 Suspense 揭示节流。 */
import { startTransition, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { parseHash, type Route } from './router.ts';

export function useHashRoute(onRouteChange?: () => void): [Route, Dispatch<SetStateAction<Route>>] {
  const [route, setRoute] = useState<Route>(() => parseHash(location.hash));
  const changeRef = useRef(onRouteChange);
  changeRef.current = onRouteChange;
  useEffect(() => {
    const onChange = () => {
      const next = parseHash(location.hash);
      startTransition(() => {
        setRoute(next);
        changeRef.current?.();
      });
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return [route, setRoute];
}