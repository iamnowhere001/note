/** 编辑器浮层（M68-02 / M71-03）：斜杠菜单与选区工具条，自绘并复用设计令牌。 */
import type { ReactNode } from 'react';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import type { SlashItem, SlashKind } from '../../../design/docsSlashItems.ts';
import type { InlineFormat, ToolbarBlock } from '../../../domain/docs/toolbar.ts';
import type { BlockCommandKind } from './blockCommands.ts';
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

interface SelectionToolbarProps {
  x: number;
  y: number;
  block: ToolbarBlock;
  onBlock: (kind: BlockCommandKind) => void;
  onFormat: (kind: InlineFormat) => void;
  onLink: () => void;
}

const SEL_FORMATS: readonly { kind: InlineFormat; label: string; icon: ReactNode }[] = [
  { kind: 'bold', label: DOCS_COPY.docsBold, icon: <IconBold /> },
  { kind: 'italic', label: DOCS_COPY.docsItalic, icon: <IconItalic /> },
  { kind: 'strike', label: DOCS_COPY.docsStrike, icon: <IconStrike /> },
  { kind: 'inline-code', label: DOCS_COPY.docsInlineCode, icon: <IconInlineCode /> },
];

export function SelectionToolbar({ x, y, block, onBlock, onFormat, onLink }: SelectionToolbarProps) {
  return (
    <div
      className="docs-selection-toolbar"
      role="toolbar"
      aria-label={DOCS_COPY.docsEditorToolbarLabel}
      style={{ left: x, top: y - 8 }}
      onMouseDown={(e) => e.preventDefault()}
    >
      <select
        className="docs-sel-select"
        aria-label={DOCS_COPY.docsToolbarStyleLabel}
        value={block}
        onChange={(e) => onBlock(e.target.value as BlockCommandKind)}
      >
        {SELECTION_STYLE_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      <span className="docs-sel-sep" aria-hidden="true" />
      {SEL_FORMATS.map((item) => (
        <button
          key={item.kind}
          type="button"
          className="docs-sel-btn"
          aria-label={item.label}
          title={item.label}
          onClick={() => onFormat(item.kind)}
        >
          {item.icon}
        </button>
      ))}
      <button type="button" className="docs-sel-btn" aria-label={DOCS_COPY.docsInsertLink} title={DOCS_COPY.docsInsertLink} onClick={onLink}>
        <IconLink />
      </button>
    </div>
  );
}