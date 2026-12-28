/** 配色面板（M104-01 / ADR-0057）：字体颜色 / 背景颜色 / 我的配色 / 恢复默认，交互对齐飞书文档配色弹层。 */
import type { CSSProperties, KeyboardEventHandler, RefObject } from 'react';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import {
  BG_COLOR_SWATCHES_LIGHT,
  BG_COLOR_SWATCHES_STRONG,
  CUSTOM_BG_FALLBACK,
  CUSTOM_TEXT_FALLBACK,
  myColorLabel,
  TEXT_COLOR_SWATCHES,
  type ColorSwatch,
} from '../../../design/docsEditorColors.ts';
import type { MyColorEntry, MyColorKind } from '../../../domain/docs/inlineColorPrefs.ts';

/** 弹层尺寸（px，供 useMenuPopover 视口钳制与上下翻转估算用；样式尺寸用 rem） */
export const COLOR_PANEL_WIDTH = 272;
export const COLOR_PANEL_HEIGHT = 340;

interface ColorPanelProps {
  pos: { left: number; top: number };
  panelRef: RefObject<HTMLDivElement | null>;
  textColor: string | null;
  textBg: string | null;
  myColors: readonly MyColorEntry[];
  onPickText: (color: string | null) => void;
  onPickBg: (color: string | null) => void;
  onPickMyColor: (entry: MyColorEntry) => void;
  onCustomPick: (kind: MyColorKind, hex: string) => void;
  onRestoreDefault: () => void;
  onKeyDown?: KeyboardEventHandler<HTMLDivElement>;
}

function SwatchButton({
  swatch,
  group,
  active,
  onPick,
  letter = false,
}: {
  swatch: ColorSwatch;
  group: string;
  active: boolean;
  onPick: (hex: string) => void;
  /** 字体颜色用白底 A 字形（ADR-0063），背景颜色保持实心色块 */
  letter?: boolean;
}) {
  const style = letter
    ? ({ '--swatch-color': swatch.hex } as CSSProperties)
    : { backgroundColor: swatch.hex };
  return (
    <button
      type="button"
      className={`docs-color-swatch${letter ? ' is-letter' : ''}${active ? ' is-active' : ''}`}
      style={style}
      aria-label={DOCS_COPY.docsColorSwatch(group, swatch.label)}
      aria-pressed={active}
      onClick={() => onPick(swatch.hex)}
    >
      {letter ? (
        <span className="docs-color-letter" aria-hidden="true">
          A
        </span>
      ) : null}
    </button>
  );
}

function CustomSwatch({
  group,
  value,
  onPick,
}: {
  group: string;
  value: string;
  onPick: (hex: string) => void;
}) {
  return (
    <label className="docs-color-swatch docs-color-custom" title={DOCS_COPY.docsColorCustom(group)}>
      <span aria-hidden="true">+</span>
      <input
        type="color"
        className="docs-color-native"
        value={value}
        aria-label={DOCS_COPY.docsColorCustom(group)}
        onChange={(e) => onPick(e.target.value)}
      />
    </label>
  );
}

export function ColorPanel({
  pos,
  panelRef,
  textColor,
  textBg,
  myColors,
  onPickText,
  onPickBg,
  onPickMyColor,
  onCustomPick,
  onRestoreDefault,
  onKeyDown,
}: ColorPanelProps) {
  const textPresetActive = (hex: string): boolean => textColor === hex;
  const bgPresetActive = (hex: string): boolean => textBg === hex;

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label={DOCS_COPY.docsColorPanelLabel}
      className="docs-color-panel pop-in"
      style={{ left: pos.left, top: pos.top, width: COLOR_PANEL_WIDTH }}
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={onKeyDown}
    >
      <section className="docs-color-group" aria-label={DOCS_COPY.docsTextColor}>
        <div className="docs-color-title">{DOCS_COPY.docsTextColor}</div>
        <div className="docs-color-grid">
          <button
            type="button"
            className={`docs-color-swatch docs-color-auto${textColor === null ? ' is-active' : ''}`}
            aria-label={DOCS_COPY.docsColorSwatch(DOCS_COPY.docsTextColor, DOCS_COPY.docsColorDefault)}
            aria-pressed={textColor === null}
            onClick={() => onPickText(null)}
          >
            <span className="docs-color-letter" aria-hidden="true">A</span>
          </button>
          {TEXT_COLOR_SWATCHES.map((swatch) => (
            <SwatchButton
              key={swatch.id}
              swatch={swatch}
              group={DOCS_COPY.docsTextColor}
              active={textPresetActive(swatch.hex)}
              onPick={(hex) => onPickText(hex)}
              letter
            />
          ))}
        </div>
        <div className="docs-color-tools">
          <CustomSwatch
            group={DOCS_COPY.docsTextColor}
            value={textColor ?? CUSTOM_TEXT_FALLBACK}
            onPick={(hex) => onCustomPick('text', hex)}
          />
        </div>
      </section>

      <section className="docs-color-group" aria-label={DOCS_COPY.docsTextBg}>
        <div className="docs-color-title">{DOCS_COPY.docsTextBg}</div>
        <div className="docs-color-grid">
          <button
            type="button"
            className={`docs-color-swatch docs-color-none${textBg === null ? ' is-active' : ''}`}
            aria-label={DOCS_COPY.docsColorSwatch(DOCS_COPY.docsTextBg, DOCS_COPY.docsColorNone)}
            aria-pressed={textBg === null}
            onClick={() => onPickBg(null)}
          />
          {BG_COLOR_SWATCHES_LIGHT.map((swatch) => (
            <SwatchButton
              key={`light-${swatch.id}`}
              swatch={swatch}
              group={DOCS_COPY.docsTextBg}
              active={bgPresetActive(swatch.hex)}
              onPick={(hex) => onPickBg(hex)}
            />
          ))}
          {BG_COLOR_SWATCHES_STRONG.map((swatch) => (
            <SwatchButton
              key={`strong-${swatch.id}`}
              swatch={swatch}
              group={DOCS_COPY.docsTextBg}
              active={bgPresetActive(swatch.hex)}
              onPick={(hex) => onPickBg(hex)}
            />
          ))}
          <CustomSwatch
            group={DOCS_COPY.docsTextBg}
            value={textBg ?? CUSTOM_BG_FALLBACK}
            onPick={(hex) => onCustomPick('bg', hex)}
          />
        </div>
      </section>

      <section className="docs-color-group" aria-label={DOCS_COPY.docsMyColors}>
        <div className="docs-color-title">{DOCS_COPY.docsMyColors}</div>
        <div className="docs-color-grid">
          {myColors.map((entry) => {
            const kindLabel = entry.kind === 'text' ? DOCS_COPY.docsTextColor : DOCS_COPY.docsTextBg;
            const active = entry.kind === 'text' ? textColor === entry.hex : textBg === entry.hex;
            return (
              <SwatchButton
                key={`${entry.kind}-${entry.hex}`}
                swatch={{ id: `${entry.kind}-${entry.hex}`, hex: entry.hex, label: myColorLabel(entry.hex, kindLabel) }}
                group={DOCS_COPY.docsMyColors}
                active={active}
                onPick={() => onPickMyColor(entry)}
                letter={entry.kind === 'text'}
              />
            );
          })}
          <CustomSwatch
            group={DOCS_COPY.docsMyColors}
            value={textColor ?? CUSTOM_TEXT_FALLBACK}
            onPick={(hex) => onCustomPick('text', hex)}
          />
        </div>
      </section>

      <button type="button" className="docs-color-reset" onClick={onRestoreDefault}>
        {DOCS_COPY.docsRestoreDefault}
      </button>
    </div>
  );
}