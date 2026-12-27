import { useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { COPY } from '../../design/copy.ts';
import { IconClose } from '../icons/Icon.tsx';
import { useDialogA11y } from './useDialogA11y.ts';

interface Props {
  title: string;
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  /** 追加到 .dialog-panel 的类名（如标签排序的定宽滚动面板、版本历史的加宽面板） */
  panelClassName?: string;
  /** 追加到 .overlay 的类名（如相关笔记的大弹窗垂直居中） */
  overlayClassName?: string;
  /** 上层还有弹层（历史版本、搜索）时暂停键盘接管，避免一次 Esc 关掉两层 */
  paused?: boolean;
  closeLabel?: string;
}

/** 居中对话框外壳：打开聚焦面板、Tab 圈在面板内、Esc / 点遮罩关闭、锁背景滚动、卸载时归还焦点；挂到 body 避免被侧栏 transform 约束 */
export function DialogShell({ title, subtitle, onClose, children, panelClassName = '', overlayClassName = '', paused = false, closeLabel = COPY.close }: Props) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogA11y(panelRef, { onEscape: onClose, paused });

  return createPortal(
    <div
      className={`overlay dialog-overlay${overlayClassName ? ` ${overlayClassName}` : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={panelRef} tabIndex={-1} className={`dialog-panel pop-in ${panelClassName}`.trim()}>
        <div className="dialog-head">
          <div>
            <h2 id={titleId} className="dialog-title">
              {title}
            </h2>
            {subtitle ? <p className="dialog-sub">{subtitle}</p> : null}
          </div>
          <button type="button" className="icon-btn dialog-close" aria-label={closeLabel} onClick={onClose}>
            <IconClose />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}