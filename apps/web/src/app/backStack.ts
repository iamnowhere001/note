/**
 * Android 系统返回键分级栈（M185-04）：`window.__noteHandleBack()` 由无操作接管层逐级收起，
 * 只有栈空时返回 'exit'，原生侧才 finish()。优先级数值越大越先处理：
 * 输入面板(50) → 搜索/设置/弹层(40–46) → 抽屉(30) → 卡片编辑/多选(20) → 非首页子路由(10) → 退出。
 */
export type BackResult = 'handled' | 'exit';

export const BACK_PRIORITY = {
  route: 10,
  edit: 20,
  drawer: 30,
  overlay: 40,
  settings: 46,
  sheet: 50,
} as const;

export interface BackHandlerEntry {
  id: string;
  priority: number;
  handle: () => void;
}

const handlers = new Map<string, BackHandlerEntry>();

/** 注册一个可返回关闭的处理者；返回注销函数（组件卸载 / 层关闭时调用） */
export function registerBackHandler(id: string, priority: number, handle: () => void): () => void {
  handlers.set(id, { id, priority, handle });
  return () => {
    if (handlers.get(id)?.handle === handle) handlers.delete(id);
  };
}

/** 处理一次系统返回：有已打开的层就收起优先级最高的一层；全部收起后返回 exit */
export function handleBack(): BackResult {
  let top: BackHandlerEntry | null = null;
  for (const entry of handlers.values()) {
    if (!top || entry.priority > top.priority) top = entry;
  }
  if (!top) return 'exit';
  top.handle();
  return 'handled';
}

/** 当前已注册的处理者 id（按优先级从高到低；供单测与诊断） */
export function activeBackHandlers(): string[] {
  return [...handlers.values()].sort((a, b) => b.priority - a.priority).map((entry) => entry.id);
}

/** 仅供单测：清空返回栈 */
export function clearBackHandlers(): void {
  handlers.clear();
}

declare global {
  interface Window {
    /** 原生返回键入口（MainActivity.onBackPressed 调 evaluateJavascript） */
    __noteHandleBack?: () => BackResult;
  }
}

/** 把返回栈挂到 window（main.tsx 启动时调用一次）；返回清理函数 */
export function installBackHandler(
  target: Window | undefined = typeof window === 'undefined' ? undefined : window,
): () => void {
  if (!target) return () => undefined;
  target.__noteHandleBack = handleBack;
  return () => {
    if (target.__noteHandleBack === handleBack) delete target.__noteHandleBack;
  };
}
