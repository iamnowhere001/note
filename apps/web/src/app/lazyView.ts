/** 可预取的懒加载视图工厂（M95-01）：模块就绪后同步渲染，不挂起；未就绪时抛加载 Promise 交给 Suspense（配合 startTransition 保留旧页面）。 */
import { createElement, type ReactElement, type ReactNode } from 'react';

/** 视图组件（函数组件）签名：惰性包装器本身也符合该签名，可直接当 JSX 组件用 */
export type LazyViewComponent<P extends object> = (props: P) => ReactNode;

export interface PreloadableView<P extends object> {
  /** 渲染组件：模块已加载时同步返回；否则抛加载 Promise 挂起 */
  View: (props: P) => ReactElement;
  /** 触发加载（幂等，多次调用复用同一 Promise）；失败后允许再次调用重试 */
  preload: () => Promise<void>;
  /** 模块是否已就绪 */
  isLoaded: () => boolean;
}

/** 动态 import 的模块形状；参数类型取 `never` 只为让任意 props 的组件都满足约束，真实 props 由 M 反推 */
type ViewModule = { default: (props: never) => unknown };
/** 从加载模块的组件签名反推 props；无参组件（如升级提示）用空对象 */
type PropsOf<M extends ViewModule> = Parameters<M['default']> extends [infer P]
  ? P extends object
    ? P
    : Record<string, never>
  : Record<string, never>;

export function createLazyView<M extends ViewModule>(loader: () => Promise<M>, name?: string): PreloadableView<PropsOf<M>> {
  type P = PropsOf<M>;
  type Loaded = M['default'];
  let loaded: Loaded | null = null;
  let pending: Promise<void> | null = null;
  let failure: unknown = null;

  const preload = (): Promise<void> => {
    if (loaded) return Promise.resolve();
    if (pending) return pending;
    failure = null;
    const next = loader().then(
      (mod) => {
        loaded = mod.default;
        pending = null;
      },
      (err: unknown) => {
        pending = null;
        failure = err;
        throw err;
      },
    );
    // 预取调用方按需 catch；挂起路径需由 React 拿到同一个 Promise，因此只吞掉未处理 rejection 警告
    next.catch(() => undefined);
    pending = next;
    return next;
  };

  function View(props: P): ReactElement {
    if (loaded) return createElement(loaded as LazyViewComponent<P>, props);
    if (failure !== null) throw failure;
    throw preload();
  }
  if (name) View.displayName = `LazyView(${name})`;

  return { View, preload, isLoaded: () => loaded !== null };
}