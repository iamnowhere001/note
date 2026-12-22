/** 行内二次确认（设置页删除/移除/撤销共用）：记录待确认项，取消时把焦点还给原触发按钮 */
import { useCallback, useRef, useState } from 'react';

export function useInlineConfirm() {
  const [confirmId, setConfirmId] = useState<string | null>(null);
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
    setConfirmId(id);
  }, []);

  const cancel = useCallback((id: string) => {
    refocusId.current = id;
    setConfirmId(null);
  }, []);

  const close = useCallback(() => {
    refocusId.current = null;
    setConfirmId(null);
  }, []);

  return { confirmId, request, cancel, close, bindTrigger };
}