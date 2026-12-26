/** 编辑器浮层（M68-02 / M71-03 / M90-01 / M93-01）：斜杠菜单与选区工具条，自绘并复用设计令牌。 */
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import { DOC_AI_COPY } from '../../../design/docAiCopy.ts';
import type { SlashItem, SlashKind } from '../../../design/docsSlashItems.ts';
import type { InlineFormat, ToolbarBlock, ToolbarState } from '../../../domain/docs/toolbar.ts';
import { IconChevron, IconSparkles } from '../../icons/Icon.tsx';
import { useMenuPopover } from '../../ui/useMenuPopover.ts';
import { BlockTypeGlyph } from './BlockTypeGlyph.tsx';
import { IconBold, IconClearFormat, IconInlineCode, IconItalic, IconLink, IconStrike, IconUnderline } from './EditorIcons.tsx';
import { SELECTION_STYLE_OPTIONS } from './selectionBar.ts';
import { ColorPanel, COLOR_PANEL_HEIGHT, COLOR_PANEL_WIDTH } from './ColorPanel.tsx';
import { PolishMenuButton } from './PolishMenuButton.tsx';
import { ToolbarTip } from './ToolbarTip.tsx';
import { platformFromNavigator } from '../../../domain/shortcuts/catalog.ts';
import { toolbarHint, type ToolbarHint, type ToolbarHintId } from '../../../domain/docs/toolbarHints.ts';
import type { PolishAction } from '../../../domain/docs/ai/polish.ts';
import { readMyColors, rememberMyColor, type MyColorEntry, type MyColorKind } from '../../../domain/docs/inlineColorPrefs.ts';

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

type InlineMarks = Pick<
  ToolbarState,
  'bold' | 'italic' | 'strike' | 'inlineCode' | 'underline' | 'textColor' | 'textBg'
>;

interface SelectionToolbarProps {
  x: number;
  y: number;
  block: ToolbarBlock;
  marks: InlineMarks;
  onBlock: (kind: ToolbarBlock) => void;
  onFormat: (kind: InlineFormat) => void;
  onLink: () => void;
  onTextColor: (color: string | null) => void;
  onTextBg: (color: string | null) => void;
  onRestoreColors: () => void;
  onClearFormat: () => void;
  /** 「问 AI」（M104-06）：只在 AI 就绪时传入；不传则不渲染该按钮 */
  onAskAi?: () => void;
  /** 「AI 改写」四动作（M104-08）：doc.polish 未就绪时不传，入口完全不渲染 */
  onPolishAi?: (action: PolishAction) => void;
  /** 样式 / 配色菜单开合上报：计入文档键盘的 overlay 状态（Esc 只关菜单不退出编辑） */
  onStyleMenuChange?: (open: boolean) => void;
  /** 供编辑器在 Esc 关闭浮层时收起样式 / 配色菜单 */
  styleCloseRef?: RefObject<(() => void) | null>;
}

/** 行内格式按钮顺序对齐飞书截图：B、S、I、U → 链接 → </> → A（字体 / 背景颜色）→ 清除格式 */
const SEL_FORMATS: readonly { kind: InlineFormat; label: string; icon: ReactNode; mark: 'bold' | 'strike' | 'italic' | 'underline'; tip: ToolbarHintId }[] = [
  { kind: 'bold', label: DOCS_COPY.docsBold, icon: <IconBold />, mark: 'bold', tip: 'bold' },
  { kind: 'strike', label: DOCS_COPY.docsStrike, icon: <IconStrike />, mark: 'strike', tip: 'strike' },
  { kind: 'italic', label: DOCS_COPY.docsItalic, icon: <IconItalic />, mark: 'italic', tip: 'italic' },
  { kind: 'underline', label: DOCS_COPY.docsUnderline, icon: <IconUnderline />, mark: 'underline', tip: 'underline' },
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
  onTextColor,
  onTextBg,
  onRestoreColors,
  onClearFormat,
  onAskAi,
  onPolishAi,
  onStyleMenuChange,
  styleCloseRef,
}: SelectionToolbarProps) {
  const [styleOpen, setStyleOpen] = useState(false);
  const [colorOpen, setColorOpen] = useState(false);
  const [myColors, setMyColors] = useState<MyColorEntry[]>(() => readMyColors());
  const styleBtnRef = useRef<HTMLButtonElement>(null);
  const styleMenuRef = useRef<HTMLDivElement>(null);
  const colorBtnRef = useRef<HTMLButtonElement>(null);
  const colorPanelRef = useRef<HTMLDivElement>(null);
  const current = SELECTION_STYLE_OPTIONS.find((opt) => opt.value === block) ?? SELECTION_STYLE_OPTIONS[0]!;
  const platform = platformFromNavigator(
    typeof navigator === 'undefined' ? '' : navigator.platform || navigator.userAgent || '',
  );

  const closeStyle = useCallback((restoreFocus = false) => {
    setStyleOpen(false);
    if (restoreFocus) styleBtnRef.current?.focus();
  }, []);
  const closeColor = useCallback((restoreFocus = false) => {
    setColorOpen(false);
    if (restoreFocus) colorBtnRef.current?.focus();
  }, []);

  const { pos: stylePos, onKeyDown: styleKeyDown } = useMenuPopover({
    open: styleOpen,
    onClose: closeStyle,
    triggerRef: styleBtnRef,
    menuRef: styleMenuRef,
    anchor: { width: STYLE_MENU_WIDTH, height: STYLE_MENU_HEIGHT, align: 'start', gap: 6 },
    dismiss: true,
  });

  const { pos: colorPos, onKeyDown: colorKeyDown } = useMenuPopover({
    open: colorOpen,
    onClose: closeColor,
    triggerRef: colorBtnRef,
    menuRef: colorPanelRef,
    anchor: { width: COLOR_PANEL_WIDTH, height: COLOR_PANEL_HEIGHT, align: 'end', gap: 6 },
    dismiss: true,
    keyboard: false,
    getInitialItem: (menu) => menu.querySelector<HTMLElement>('.docs-color-swatch'),
  });

  useEffect(() => {
    if (!styleCloseRef) return;
    styleCloseRef.current = () => {
      setStyleOpen(false);
      setColorOpen(false);
    };
    return () => {
      styleCloseRef.current = null;
    };
  }, [styleCloseRef]);

  const menuOpen = styleOpen || colorOpen;
  useEffect(() => {
    onStyleMenuChange?.(menuOpen);
    return () => {
      if (menuOpen) onStyleMenuChange?.(false);
    };
  }, [menuOpen, onStyleMenuChange]);

  const toggleStyle = () => {
    setStyleOpen((open) => {
      if (!open) setColorOpen(false);
      return !open;
    });
  };
  const toggleColor = () => {
    setColorOpen((open) => {
      if (!open) setStyleOpen(false);
      return !open;
    });
  };

  const pickText = (color: string | null) => {
    setColorOpen(false);
    onTextColor(color);
  };
  const pickBg = (color: string | null) => {
    setColorOpen(false);
    onTextBg(color);
  };
  const customPick = (kind: MyColorKind, hex: string) => {
    setMyColors(rememberMyColor(hex, kind));
    setColorOpen(false);
    if (kind === 'text') onTextColor(hex);
    else onTextBg(hex);
  };
  const pickMyColor = (entry: MyColorEntry) => {
    setColorOpen(false);
    if (entry.kind === 'text') onTextColor(entry.hex);
    else onTextBg(entry.hex);
  };
  const restoreDefault = () => {
    setColorOpen(false);
    onRestoreColors();
  };

  const colorGlyphStyle = {
    ...(marks.textColor ? { '--sel-color': marks.textColor } : {}),
    ...(marks.textBg ? { '--sel-bg': marks.textBg } : {}),
  } as CSSProperties;

  return (
    <div
      className="docs-selection-toolbar"
      role="toolbar"
      aria-label={DOCS_COPY.docsEditorToolbarLabel}
      style={{ left: x, top: y - 8 }}
      onMouseDown={(e) => e.preventDefault()}
    >
      <ToolbarTip hint={toolbarHint('style', platform)} align="start">
        <button
          ref={styleBtnRef}
          type="button"
          className={`docs-sel-style${styleOpen ? ' is-open' : ''}`}
          aria-label={DOCS_COPY.docsToolbarStyleButton(current.label)}
          aria-haspopup="menu"
          aria-expanded={styleOpen}
          onClick={toggleStyle}
        >
          <BlockTypeGlyph block={block} size={16} />
          <IconChevron size={11} className="docs-sel-style-caret" />
        </button>
      </ToolbarTip>
      <span className="docs-sel-sep" aria-hidden="true" />
      {SEL_FORMATS.map((item) => (
        <FormatButton
          key={item.kind}
          label={item.label}
          icon={item.icon}
          active={marks[item.mark]}
          onFormat={onFormat}
          kind={item.kind}
          hint={toolbarHint(item.tip, platform)}
        />
      ))}
      <ToolbarTip hint={toolbarHint('link', platform)}>
        <button type="button" className="docs-sel-btn" aria-label={DOCS_COPY.docsInsertLink} onClick={onLink}>
          <IconLink />
        </button>
      </ToolbarTip>
      <FormatButton
        label={DOCS_COPY.docsInlineCode}
        icon={<IconInlineCode />}
        active={marks.inlineCode}
        onFormat={onFormat}
        kind="inline-code"
        hint={toolbarHint('inline-code', platform)}
      />
      <ToolbarTip hint={toolbarHint('color', platform)}>
        <button
          ref={colorBtnRef}
          type="button"
          className={`docs-sel-btn docs-sel-color${colorOpen ? ' is-open' : ''}${marks.textBg ? ' has-bg' : ''}`}
          aria-label={DOCS_COPY.docsColorButtonLabel}
          aria-haspopup="dialog"
          aria-expanded={colorOpen}
          onClick={toggleColor}
        >
          <span className="docs-sel-color-glyph" style={colorGlyphStyle} aria-hidden="true">
            <span className="docs-sel-color-letter">A</span>
            <span className="docs-sel-color-bar" />
          </span>
          <IconChevron size={10} className="docs-sel-color-caret" />
        </button>
      </ToolbarTip>
      <span className="docs-sel-sep" aria-hidden="true" />
      <ToolbarTip hint={toolbarHint('clear-format', platform)} align="end">
        <button
          type="button"
          className="docs-sel-btn"
          aria-label={DOCS_COPY.docsClearFormat}
          onClick={onClearFormat}
        >
          <IconClearFormat />
        </button>
      </ToolbarTip>
      {onAskAi ? (
        <>
          <span className="docs-sel-sep" aria-hidden="true" />
          <button type="button" className="docs-sel-ai" onClick={onAskAi}>
            <IconSparkles size={12} className="docs-sel-ai-glyph" />
            {DOC_AI_COPY.docAskTrigger}
          </button>
        </>
      ) : null}
      {onPolishAi ? (
        <>
          {onAskAi ? null : <span className="docs-sel-sep" aria-hidden="true" />}
          <PolishMenuButton onPick={onPolishAi} />
        </>
      ) : null}
      {styleOpen &&
        stylePos &&
        createPortal(
          <div
            ref={styleMenuRef}
            role="menu"
            aria-label={DOCS_COPY.docsToolbarStyleLabel}
            className="docs-sel-menu pop-in"
            style={{ left: stylePos.left, top: stylePos.top, width: STYLE_MENU_WIDTH }}
            onKeyDown={styleKeyDown}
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
      {colorOpen && colorPos && createPortal(
        <ColorPanel
          pos={colorPos}
          panelRef={colorPanelRef}
          textColor={marks.textColor}
          textBg={marks.textBg}
          myColors={myColors}
          onPickText={pickText}
          onPickBg={pickBg}
          onPickMyColor={pickMyColor}
          onCustomPick={customPick}
          onRestoreDefault={restoreDefault}
          onKeyDown={colorKeyDown}
        />,
        document.body,
      )}
    </div>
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

function FormatButton({ kind, label, icon, active, onFormat, hint }: FormatButtonProps) {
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
