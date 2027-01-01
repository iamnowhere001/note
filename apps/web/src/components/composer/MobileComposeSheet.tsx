/** Android 全屏输入面板（M185-04）：顶部「完成 + 写一条」，下方复用现有 Composer；返回键与下滑由父级关闭 */
import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { COPY } from '../../design/copy.ts';
import { useBackHandler } from '../../app/useBackHandler.ts';
import { BACK_PRIORITY } from '../../app/backStack.ts';

interface Props {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}

export function MobileComposeSheet({ open, onClose, children }: Props) {
  useBackHandler('compose-sheet', BACK_PRIORITY.sheet, open, onClose);

  // 面板打开时锁页面滚动，避免背后时间线跟着手指晃
  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    root.classList.add('mobile-sheet-open');
    return () => root.classList.remove('mobile-sheet-open');
  }, [open]);

  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div className="mobile-sheet" role="dialog" aria-modal="true" aria-label={COPY.mobileComposeTitle}>
      <header className="mobile-sheet-head">
        <button type="button" className="mobile-sheet-done" onClick={onClose}>
          {COPY.mobileComposeDone}
        </button>
        <span className="mobile-sheet-title">{COPY.mobileComposeTitle}</span>
        <span className="mobile-sheet-spacer" aria-hidden="true" />
      </header>
      <div className="mobile-sheet-body">{children}</div>
    </div>,
    document.body,
  );
}
