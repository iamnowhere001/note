/** 编辑器浮层（M68-02 / M71-03 / M90-01 / M93-01）：斜杠菜单与选区工具条，自绘并复用设计令牌。 */
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import type { SlashItem, SlashKind } from '../../../design/docsSlashItems.ts';
import type { InlineFormat, ToolbarBlock, ToolbarState } from '../../../domain/docs/toolbar.ts';
import { IconChevron } from '../../icons/Icon.tsx';
import { useMenuPopover } from '../../ui/useMenuPopover.ts';
import { BlockTypeGlyph } from './BlockTypeGlyph.tsx';
import { IconBold, IconInlineCode, IconItalic, IconLink, IconStrike } from './EditorIcons.tsx';
import { SELECTION_STYLE_OPTIONS } from './selectionBar.ts';

interface SlashMenuProps {
  active: number;
  x: number;
  y: number;
  items: readonly SlashItem[];
  onPick: (kind: SlashKind) => void;
}

export function SlashMenu({ active, x, y, items, onPick }: SlashMenuProps) {
  return (
    <div
      className="docs-slash-menu"
      role="listbox"
      aria-label={DOCS_COPY.docsSlashMenuLabel}
      style={{ left: x, top: y }}
    >
      {items.length === 0 ? (
        <div className="docs-slash-empty" role="presentation">
          {DOCS_COPY.docsSlashEmpty}
        </div>
      ) : (
        items.map((item, i) => (
          <button
            key={item.kind}
            type="button"
            role="option"
            aria-selected={i === active}
            className={`docs-slash-item${i === active ? ' is-active' : ''}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onPick(item.kind)}
          >
            {item.label}
          </button>
        ))
      )}
    </div>
  );
}

type InlineMarks = Pick<ToolbarState, 'bold' | 'italic' | 'strike' | 'inlineCode'>;

interface SelectionToolbarProps {
  x: number;
  y: number;
  block: ToolbarBlock;
  marks: InlineMarks;
  onBlock: (kind: ToolbarBlock) => void;
  onFormat: (kind: InlineFormat) => void;
  onLink: () => void;
  /** 样式菜单开合上报：计入文档键盘的 overlay 状态（Esc 只关菜单不退出编辑） */
  onStyleMenuChange?: (open: boolean) => void;
  /** 供编辑器在 Esc 关闭浮层时收起样式菜单 */
  styleCloseRef?: RefObject<(() => void) | null>;
}

/** 行内格式按钮顺序对齐参考截图：B、S、I、链接、</>；每项带激活态（当前选区已应用该标记） */
const SEL_FORMATS: readonly { kind: InlineFormat; label: string; icon: ReactNode; mark: keyof InlineMarks }[] = [
  { kind: 'bold', label: DOCS_COPY.docsBold, icon: <IconBold />, mark: 'bold' },
  { kind: 'strike', label: DOCS_COPY.docsStrike, icon: <IconStrike />, mark: 'strike' },
  { kind: 'italic', label: DOCS_COPY.docsItalic, icon: <IconItalic />, mark: 'italic' },
  { kind: 'inline-code', label: DOCS_COPY.docsInlineCode, icon: <IconInlineCode />, mark: 'inlineCode' },
];

const STYLE_MENU_WIDTH = 180;
const STYLE_MENU_ROW = 32;
const STYLE_MENU_HEIGHT = SELECTION_STYLE_OPTIONS.length * STYLE_MENU_ROW + 12;

export function SelectionToolbar({
  x,
  y,
  block,
  marks,
  onBlock,
  onFormat,
  onLink,
  onStyleMenuChange,
  styleCloseRef,
}: SelectionToolbarProps) {
  const [styleOpen, setStyleOpen] = useState(false);
  const styleBtnRef = useRef<HTMLButtonElement>(null);
  const styleMenuRef = useRef<HTMLDivElement>(null);
  const current = SELECTION_STYLE_OPTIONS.find((opt) => opt.value === block) ?? SELECTION_STYLE_OPTIONS[0]!;

  const closeStyle = useCallback(() => {
    setStyleOpen(false);
    styleBtnRef.current?.focus();
  }, []);

  const { pos, onKeyDown } = useMenuPopover({
    open: styleOpen,
    onClose: closeStyle,
    triggerRef: styleBtnRef,
    menuRef: styleMenuRef,
    anchor: { width: STYLE_MENU_WIDTH, height: STYLE_MENU_HEIGHT, align: 'start', gap: 6 },
    dismiss: true,
  });

  useEffect(() => {
    if (!styleCloseRef) return;
    styleCloseRef.current = () => setStyleOpen(false);
    return () => {
      styleCloseRef.current = null;
    };
  }, [styleCloseRef]);

  useEffect(() => {
    onStyleMenuChange?.(styleOpen);
    return () => {
      if (styleOpen) onStyleMenuChange?.(false);
    };
  }, [styleOpen, onStyleMenuChange]);

  return (
    <div
      className="docs-selection-toolbar"
      role="toolbar"
      aria-label={DOCS_COPY.docsEditorToolbarLabel}
      style={{ left: x, top: y - 8 }}
      onMouseDown={(e) => e.preventDefault()}
    >
      <button
        ref={styleBtnRef}
        type="button"
        className={`docs-sel-style${styleOpen ? ' is-open' : ''}`}
        aria-label={DOCS_COPY.docsToolbarStyleButton(current.label)}
        aria-haspopup="menu"
        aria-expanded={styleOpen}
        onClick={() => setStyleOpen((open) => !open)}
      >
        <BlockTypeGlyph block={block} size={16} />
        <IconChevron size={11} className="docs-sel-style-caret" />
      </button>
      <span className="docs-sel-sep" aria-hidden="true" />
      {SEL_FORMATS.slice(0, 3).map((item) => (
        <FormatButton key={item.kind} item={item} active={marks[item.mark]} onFormat={onFormat} />
      ))}
      <button type="button" className="docs-sel-btn" aria-label={DOCS_COPY.docsInsertLink} title={DOCS_COPY.docsInsertLink} onClick={onLink}>
        <IconLink />
      </button>
      <FormatButton item={SEL_FORMATS[3]!} active={marks.inlineCode} onFormat={onFormat} />
      {styleOpen &&
        pos &&
        createPortal(
          <div
            ref={styleMenuRef}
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
                  onClick={() => {
                    setStyleOpen(false);
                    onBlock(opt.value);
                  }}
                >
                  <span className="docs-sel-menu-glyph" aria-hidden="true">
                    <BlockTypeGlyph block={opt.value} size={16} />
                  </span>
                  <span className="docs-sel-menu-label">{opt.label}</span>
                  {active ? (
                    <span className="docs-sel-menu-check" aria-hidden="true">
                      ✓
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>,
          document.body,
        )}
    </div>
  );
}

interface FormatButtonProps {
  item: (typeof SEL_FORMATS)[number];
  active: boolean;
  onFormat: (kind: InlineFormat) => void;
}

function FormatButton({ item, active, onFormat }: FormatButtonProps) {
  return (
    <button
      type="button"
      className={`docs-sel-btn${active ? ' is-active' : ''}`}
      aria-label={item.label}
      aria-pressed={active}
      title={item.label}
      onClick={() => onFormat(item.kind)}
    >
      {item.icon}
    </button>
  );
}