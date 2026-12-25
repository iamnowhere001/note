/** 文档页图标入口（P1-1 / ADR-0053 / M79-01）：与知识库、标签共用 IconPicker 与同一份 48 个预设；显示为彩色方块图形。 */
import { useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { DocIcon } from '@note/core';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { IconImage } from '../icons/Icon.tsx';
import { PresetIcon } from '../ui/PresetIcon.tsx';
import { IconPicker } from '../ui/IconPicker.tsx';
import { useMenuPopover } from '../ui/useMenuPopover.ts';

interface Props {
  icon: DocIcon | null;
  onChange: (icon: DocIcon | null) => void;
}

const POPOVER_WIDTH = 336;
const POPOVER_HEIGHT = 300;

export function DocIconPicker({ icon, onChange }: Props) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const close = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  };
  const { pos, onKeyDown } = useMenuPopover({
    open,
    onClose: close,
    triggerRef,
    menuRef: popoverRef,
    anchor: { width: POPOVER_WIDTH, height: POPOVER_HEIGHT, align: 'start', gap: 6 },
    keyboard: false,
    getInitialItem: (menu) =>
      menu.querySelector<HTMLElement>('.icon-option[aria-pressed="true"]') ?? menu.querySelector<HTMLElement>('.icon-option'),
  });
  const handleKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close(true);
      return;
    }
    onKeyDown(e);
  };
  const label = icon ? DOCS_COPY.docsDocIconChange : DOCS_COPY.docsDocIconAdd;
  return (
    <div className="docs-doc-icon-wrap">
      <button
        ref={triggerRef}
        type="button"
        className={`docs-doc-icon-trigger${icon ? ' has-icon' : ''}`}
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={label}
        onClick={() => setOpen((prev) => !prev)}
      >
        {icon ? (
          <>
            <PresetIcon icon={icon} size={44} />
            <span className="sr-only">{icon}</span>
          </>
        ) : (
          <>
            <IconImage size={14} />
            <span>{DOCS_COPY.docsDocIconAdd}</span>
          </>
        )}
      </button>
      {open ? (
        <div
          ref={popoverRef}
          className="docs-doc-icon-popover"
          role="dialog"
          aria-label={DOCS_COPY.docsDocIconLabel}
          style={pos ? { left: pos.left, top: pos.top, width: POPOVER_WIDTH } : undefined}
          onKeyDown={handleKeyDown}
        >
          <IconPicker
            value={icon}
            onChange={(next) => {
              onChange(next);
              close(true);
            }}
            label={DOCS_COPY.docsDocIconLabel}
            noneLabel={DOCS_COPY.docsKbIconNone}
          />
        </div>
      ) : null}
    </div>
  );
}
