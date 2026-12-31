/** 选区工具条菜单与格式按钮（M151-01）：样式菜单、对齐菜单与行内格式按钮，从 EditorOverlays 拆出。 */
import type { KeyboardEventHandler, ReactNode, RefObject } from 'react';
import { createPortal } from 'react-dom';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import type { BlockAlign } from '../../../domain/docs/blockAlign.ts';
import type { InlineFormat, ToolbarBlock } from '../../../domain/docs/toolbar.ts';
import type { ToolbarHint, ToolbarHintId } from '../../../domain/docs/toolbarHints.ts';
import {
  chordLabel,
  renderChord,
  type ShortcutChord,
  type ShortcutPlatform,
} from '../../../domain/shortcuts/catalog.ts';
import { IconCheck } from '../../icons/Icon.tsx';
import { BlockTypeGlyph } from './BlockTypeGlyph.tsx';
import {
  IconAlignCenter,
  IconAlignJustify,
  IconAlignLeft,
  IconAlignRight,
  IconBold,
  IconItalic,
  IconStrike,
  IconUnderline,
} from './EditorIcons.tsx';
import { SELECTION_STYLE_OPTIONS } from './selectionBar.ts';
import { ToolbarTip } from './ToolbarTip.tsx';

/** 行内格式按钮顺序对齐飞书截图：B、S、I、U → 链接 → </> → A（字体 / 背景颜色）→ 清除格式 */
export const SEL_FORMATS: readonly {
  kind: InlineFormat;
  label: string;
  icon: ReactNode;
  mark: 'bold' | 'strike' | 'italic' | 'underline';
  tip: ToolbarHintId;
}[] = [
  { kind: 'bold', label: DOCS_COPY.docsBold, icon: <IconBold />, mark: 'bold', tip: 'bold' },
  { kind: 'strike', label: DOCS_COPY.docsStrike, icon: <IconStrike />, mark: 'strike', tip: 'strike' },
  { kind: 'italic', label: DOCS_COPY.docsItalic, icon: <IconItalic />, mark: 'italic', tip: 'italic' },
  { kind: 'underline', label: DOCS_COPY.docsUnderline, icon: <IconUnderline />, mark: 'underline', tip: 'underline' },
];

export const STYLE_MENU_WIDTH = 180;
const STYLE_MENU_ROW = 32;
export const STYLE_MENU_HEIGHT = SELECTION_STYLE_OPTIONS.length * STYLE_MENU_ROW + 12;

export const ALIGN_OPTIONS: readonly {
  value: BlockAlign;
  label: string;
  icon: ReactNode;
  chord: ShortcutChord;
}[] = [
  { value: 'left', label: DOCS_COPY.docsAlignLeft, icon: <IconAlignLeft />, chord: { keys: ['mod', 'shift', 'L'] } },
  { value: 'center', label: DOCS_COPY.docsAlignCenter, icon: <IconAlignCenter />, chord: { keys: ['mod', 'shift', 'E'] } },
  { value: 'right', label: DOCS_COPY.docsAlignRight, icon: <IconAlignRight />, chord: { keys: ['mod', 'shift', 'R'] } },
  { value: 'justify', label: DOCS_COPY.docsAlignJustify, icon: <IconAlignJustify />, chord: { keys: ['mod', 'shift', 'J'] } },
];
export const ALIGN_MENU_WIDTH = 232;
const ALIGN_MENU_ROW = 32;
export const ALIGN_MENU_HEIGHT = ALIGN_OPTIONS.length * ALIGN_MENU_ROW + 12;

interface MenuPos {
  left: number;
  top: number;
}

interface StyleMenuProps {
  pos: MenuPos;
  menuRef: RefObject<HTMLDivElement | null>;
  onKeyDown: KeyboardEventHandler<HTMLDivElement>;
  block: ToolbarBlock;
  onPick: (block: ToolbarBlock) => void;
}

export function StyleMenu({ pos, menuRef, onKeyDown, block, onPick }: StyleMenuProps) {
  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={DOCS_COPY.docsToolbarStyleLabel}
      className="docs-sel-menu pop-in"
      style={{ left: pos.left, top: pos.top, width: STYLE_MENU_WIDTH }}
      onKeyDown={onKeyDown}
      onClick={(e) => e.stopPropagation()}
    >
      {SELECTION_STYLE_OPTIONS.map((opt) => {
        const active = opt.value === block;
        return (
          <button
            key={opt.value}
            type="button"
            role="menuitemradio"
            aria-checked={active}
            className={`docs-sel-menu-item${active ? ' is-checked' : ''}`}
            onClick={() => onPick(opt.value)}
          >
            <span className="docs-sel-menu-glyph" aria-hidden="true">
              <BlockTypeGlyph block={opt.value} size={16} />
            </span>
            <span className="docs-sel-menu-label">{opt.label}</span>
            {active ? (
              <span className="docs-sel-menu-check" aria-hidden="true">
                <IconCheck size={14} />
              </span>
            ) : null}
          </button>
        );
      })}
    </div>,
    document.body,
  );
}

interface AlignMenuProps {
  pos: MenuPos;
  menuRef: RefObject<HTMLDivElement | null>;
  onKeyDown: KeyboardEventHandler<HTMLDivElement>;
  align: BlockAlign;
  platform: ShortcutPlatform;
  onPick: (align: BlockAlign) => void;
}

export function AlignMenu({ pos, menuRef, onKeyDown, align, platform, onPick }: AlignMenuProps) {
  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={DOCS_COPY.docsAlignMenuLabel}
      className="docs-sel-menu pop-in"
      style={{ left: pos.left, top: pos.top, width: ALIGN_MENU_WIDTH }}
      onKeyDown={onKeyDown}
      onClick={(e) => e.stopPropagation()}
    >
      {ALIGN_OPTIONS.map((opt) => {
        const active = opt.value === align;
        const keys = renderChord(opt.chord, platform);
        return (
          <button
            key={opt.value}
            type="button"
            role="menuitemradio"
            aria-checked={active}
            aria-label={opt.label}
            className={`docs-sel-menu-item${active ? ' is-checked' : ''}`}
            onClick={() => onPick(opt.value)}
          >
            <span className="docs-sel-menu-glyph" aria-hidden="true">
              {opt.icon}
            </span>
            <span className="docs-sel-menu-label">{opt.label}</span>
            <span className="docs-sel-menu-keys" aria-hidden="true">
              {chordLabel(keys, platform)}
            </span>
            <span className="docs-sel-menu-check" aria-hidden="true">
              {active ? <IconCheck size={14} /> : null}
            </span>
          </button>
        );
      })}
    </div>,
    document.body,
  );
}

interface FormatButtonProps {
  kind: InlineFormat;
  label: string;
  icon: ReactNode;
  active: boolean;
  onFormat: (kind: InlineFormat) => void;
  hint: ToolbarHint;
}

export function FormatButton({ kind, label, icon, active, onFormat, hint }: FormatButtonProps) {
  return (
    <ToolbarTip hint={hint}>
      <button
        type="button"
        className={`docs-sel-btn${active ? ' is-active' : ''}`}
        aria-label={label}
        aria-pressed={active}
        onClick={() => onFormat(kind)}
      >
        {icon}
      </button>
    </ToolbarTip>
  );
}
