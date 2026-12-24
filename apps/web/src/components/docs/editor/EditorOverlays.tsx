/** 编辑器浮层（M68-02）：斜杠菜单与选区工具条，自绘并复用设计令牌。 */
import { DOCS_COPY } from '../../../design/docsCopy.ts';

export type SlashKind = 'h1' | 'h2' | 'h3' | 'bullet' | 'ordered' | 'quote' | 'code' | 'hr';

export interface SlashItem {
  kind: SlashKind;
  label: string;
}

export const SLASH_ITEMS: readonly SlashItem[] = [
  { kind: 'h1', label: DOCS_COPY.docsSlashHeading1 },
  { kind: 'h2', label: DOCS_COPY.docsSlashHeading2 },
  { kind: 'h3', label: DOCS_COPY.docsSlashHeading3 },
  { kind: 'bullet', label: DOCS_COPY.docsSlashBulletList },
  { kind: 'ordered', label: DOCS_COPY.docsSlashOrderedList },
  { kind: 'quote', label: DOCS_COPY.docsSlashQuote },
  { kind: 'code', label: DOCS_COPY.docsSlashCodeBlock },
  { kind: 'hr', label: DOCS_COPY.docsSlashHr },
];

interface SlashMenuProps {
  active: number;
  x: number;
  y: number;
  onPick: (kind: SlashKind) => void;
}

export function SlashMenu({ active, x, y, onPick }: SlashMenuProps) {
  return (
    <div
      className="docs-slash-menu"
      role="listbox"
      aria-label={DOCS_COPY.docsSlashMenuLabel}
      style={{ left: x, top: y }}
    >
      {SLASH_ITEMS.map((item, i) => (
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
      ))}
    </div>
  );
}

interface SelectionToolbarProps {
  x: number;
  y: number;
  onFormat: (kind: 'bold' | 'italic' | 'inline-code') => void;
  onLink: () => void;
}

export function SelectionToolbar({ x, y, onFormat, onLink }: SelectionToolbarProps) {
  return (
    <div
      className="docs-selection-toolbar"
      role="toolbar"
      aria-label={DOCS_COPY.docsEditorToolbarLabel}
      style={{ left: x, top: y - 8 }}
      onMouseDown={(e) => e.preventDefault()}
    >
      <button type="button" className="docs-sel-btn" aria-label={DOCS_COPY.docsBold} onClick={() => onFormat('bold')}>
        B
      </button>
      <button type="button" className="docs-sel-btn" aria-label={DOCS_COPY.docsItalic} onClick={() => onFormat('italic')}>
        I
      </button>
      <button
        type="button"
        className="docs-sel-btn"
        aria-label={DOCS_COPY.docsInlineCode}
        onClick={() => onFormat('inline-code')}
      >
        {'</>'}
      </button>
      <button type="button" className="docs-sel-btn" aria-label={DOCS_COPY.docsInsertLink} onClick={onLink}>
        🔗
      </button>
    </div>
  );
}
