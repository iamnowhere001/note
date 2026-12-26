/** 批注结果下的「换个视角」菜单（M104-05）：提问 / 盲点 / 行动 / 连接 单选；锚定浮层复用 useMenuPopover。
 *  由 AnnotationNote 懒加载块内使用，样式随 annotation.css；Esc 只关菜单并把焦点还给触发按钮。 */
import { useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ANNOTATION_LENSES, type AnnotationLens } from '../../domain/ai/annotation.ts';
import { ANNOTATION_LENS_LABEL } from '../../design/annotationCopy.ts';
import { COPY } from '../../design/copy.ts';
import { IconCheck, IconChevron } from '../icons/Icon.tsx';
import { useMenuPopover } from '../ui/useMenuPopover.ts';

const MENU_WIDTH = 136;
const MENU_HEIGHT = 168;

export interface AnnotationLensMenuProps {
  lens: AnnotationLens;
  busy: boolean;
  onPick: (lens: AnnotationLens) => void;
}

export function AnnotationLensMenu({ lens, busy, onPick }: AnnotationLensMenuProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  const { pos, onKeyDown } = useMenuPopover({
    open,
    onClose: close,
    triggerRef,
    menuRef,
    anchor: { width: MENU_WIDTH, height: MENU_HEIGHT, align: 'end', gap: 6 },
    getInitialItem: (menu) => menu.querySelector<HTMLElement>('[aria-checked="true"]') ?? menu.querySelector<HTMLElement>('button'),
  });

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="btn btn-text btn-sm annot-action annot-lens-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={busy}
        onClick={() => {
          if (open) close(true);
          else setOpen(true);
        }}
      >
        {COPY.annotLens}
        <IconChevron size={10} className="annot-lens-caret" />
      </button>
      {open && pos
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              aria-label={COPY.annotLens}
              className="annot-lens-menu pop-in"
              style={{ left: pos.left, top: pos.top, width: MENU_WIDTH }}
              onKeyDown={onKeyDown}
            >
              {ANNOTATION_LENSES.map((item) => (
                <button
                  key={item}
                  type="button"
                  role="menuitemradio"
                  aria-checked={item === lens}
                  className={`annot-lens-item${item === lens ? ' is-active' : ''}`}
                  onClick={() => {
                    close(false);
                    onPick(item);
                  }}
                >
                  <span>{ANNOTATION_LENS_LABEL[item]}</span>
                  {item === lens ? <IconCheck size={12} /> : null}
                </button>
              ))}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}