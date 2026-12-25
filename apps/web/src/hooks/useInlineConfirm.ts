/** 行内二次确认（设置页与回收站文档共用）：记录待确认项，取消时把焦点还给原触发按钮 */
import { useCallback, useRef, useState } from 'react';

export type InlineConfirmAction = { type: 'request'; id: string } | { type: 'cancel'; id: string } | { type: 'close' };

/** 纯状态转移：cancel 只退出正在确认的那一项，过期回调不会误关其它确认 */
export function nextConfirmId(current: string | null, action: InlineConfirmAction): string | null {
  if (action.type === 'request') return action.id;
  if (action.type === 'cancel') return current === action.id ? null : current;
  return null;
}

export function useInlineConfirm() {
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const confirmIdRef = useRef<string | null>(null);
  confirmIdRef.current = confirmId;
  const triggers = useRef(new Map<string, HTMLButtonElement>());
  const refocusId = useRef<string | null>(null);

  /** 绑定触发按钮；取消确认后按钮重新挂载时自动回焦 */
  const bindTrigger = (id: string) => (node: HTMLButtonElement | null) => {
    if (node) {
      triggers.current.set(id, node);
      if (refocusId.current === id) {
        refocusId.current = null;
        node.focus();
      }
    } else {
      triggers.current.delete(id);
    }
  };

  const request = useCallback((id: string) => {
    refocusId.current = null;
    setConfirmId((current) => nextConfirmId(current, { type: 'request', id }));
  }, []);

  const cancel = useCallback((id: string) => {
    if (confirmIdRef.current === id) refocusId.current = id;
    setConfirmId((current) => nextConfirmId(current, { type: 'cancel', id }));
  }, []);

  const close = useCallback(() => {
    refocusId.current = null;
    setConfirmId((current) => nextConfirmId(current, { type: 'close' }));
  }, []);

  return { confirmId, request, cancel, close, bindTrigger };
}