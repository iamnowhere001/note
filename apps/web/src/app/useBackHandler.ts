/** React 侧返回键注册：active 为真时把 onBack 推入分级返回栈，关闭/卸载自动注销（M185-04） */
import { useEffect, useRef } from 'react';
import { registerBackHandler } from './backStack.ts';

export function useBackHandler(id: string, priority: number, active: boolean, onBack: () => void): void {
  const handlerRef = useRef(onBack);
  handlerRef.current = onBack;
  useEffect(() => {
    if (!active) return;
    return registerBackHandler(id, priority, () => handlerRef.current());
  }, [id, priority, active]);
}
