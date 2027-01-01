/**
 * Android 壳：原生「写一条」快捷方式请求打开输入面板（M185-05）。
 * 用挂起标记兜住「导航回首页 → 首页输入坞尚未挂载」的空档；只有首页输入坞（draftKey === 'main'）消费它。
 */
const listeners = new Set<() => void>();
let pending = false;

export function requestComposeOpen(): void {
  pending = true;
  for (const listener of [...listeners]) listener();
}

/** 取走并清空挂起标记（输入坞挂载时调用，避免错过刚发出的请求） */
export function consumeComposeOpen(): boolean {
  const had = pending;
  pending = false;
  return had;
}

export function subscribeComposeOpen(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 仅单测：清空挂起标记与订阅 */
export function resetComposeOpenBus(): void {
  pending = false;
  listeners.clear();
}
