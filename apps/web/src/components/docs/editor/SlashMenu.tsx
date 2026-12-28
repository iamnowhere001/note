/** 斜杠菜单（M151-01 从 EditorOverlays 拆出）：按输入位置浮出的插入内容列表。 */
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import type { SlashItem, SlashKind } from '../../../design/docsSlashItems.ts';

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
