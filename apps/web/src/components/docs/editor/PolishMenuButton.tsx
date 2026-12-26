/** 选区浮条「AI 改写」入口与四动作菜单（M104-08，ADR-0058）：弹出菜单复用 docs-sel-menu 版式与定位钩子。 */
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DOC_POLISH_COPY } from '../../../design/docAiCopy.ts';
import { POLISH_ACTIONS, polishActionLabel, type PolishAction } from '../../../domain/docs/ai/polish.ts';
import { IconChevron, IconSparkles } from '../../icons/Icon.tsx';
import { useMenuPopover } from '../../ui/useMenuPopover.ts';

const MENU_WIDTH = 136;
const MENU_ROW = 32;
const MENU_HEIGHT = POLISH_ACTIONS.length * MENU_ROW + 12;

export function PolishMenuButton({ onPick }: { onPick: (action: PolishAction) => void }) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const close = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) btnRef.current?.focus();
  };
  const { pos, onKeyDown } = useMenuPopover({
    open,
    onClose: close,
    triggerRef: btnRef,
    menuRef,
    anchor: { width: MENU_WIDTH, height: MENU_HEIGHT, align: 'end', gap: 6 },
    dismiss: true,
  });
  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={`docs-sel-ai docs-sel-ai-draft${open ? ' is-open' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={DOC_POLISH_COPY.menuLabel}
        title={DOC_POLISH_COPY.menuLabel}
        onClick={() => setOpen((v) => !v)}
      >
        <IconSparkles size={12} className="docs-sel-ai-glyph" />
        {DOC_POLISH_COPY.trigger}
        <IconChevron size={10} className="docs-sel-color-caret" />
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={DOC_POLISH_COPY.menuLabel}
            className="docs-sel-menu docs-polish-menu pop-in"
            style={{ left: pos.left, top: pos.top, width: MENU_WIDTH }}
            onKeyDown={onKeyDown}
            onClick={(e) => e.stopPropagation()}
          >
            {POLISH_ACTIONS.map((action) => (
              <button
                key={action}
                type="button"
                role="menuitem"
                className="docs-sel-menu-item docs-polish-menu-item"
                onClick={() => {
                  setOpen(false);
                  onPick(action);
                }}
              >
                <span className="docs-sel-menu-label">{polishActionLabel(action)}</span>
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}