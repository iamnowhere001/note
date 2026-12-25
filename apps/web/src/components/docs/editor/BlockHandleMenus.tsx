/** 块首菜单（M88-03）：「+」插入菜单（与斜杠菜单同源）与六点手柄块操作菜单，支持悬停/键盘激活态。 */
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import { BLOCK_INSERT_ITEMS, type SlashKind } from '../../../design/docsSlashItems.ts';
import { ACTION_KEYS, ACTION_LABEL, type ActionKey } from './blockHandleGeometry.tsx';

export interface InsertMenuState {
  x: number;
  y: number;
  active: number;
}

export interface ActionsMenuState {
  x: number;
  y: number;
  active: number;
  index: number;
}

interface InsertProps {
  menu: InsertMenuState;
  onHover: (active: number) => void;
  onPick: (kind: SlashKind) => void;
  onKeep: () => void;
}

export function BlockInsertMenu({ menu, onHover, onPick, onKeep }: InsertProps) {
  return (
    <div
      className="docs-block-menu docs-block-insert-menu"
      role="listbox"
      aria-label={DOCS_COPY.docsBlockMenuLabel}
      style={{ left: menu.x, top: menu.y }}
      onMouseDown={(e) => e.preventDefault()}
      onMouseEnter={onKeep}
    >
      {BLOCK_INSERT_ITEMS.map((item, i) => (
        <button
          key={item.kind}
          type="button"
          role="option"
          aria-selected={i === menu.active}
          className={`docs-slash-item${i === menu.active ? ' is-active' : ''}`}
          onMouseEnter={() => onHover(i)}
          onClick={() => onPick(item.kind)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

interface ActionsProps {
  menu: ActionsMenuState;
  onHover: (active: number) => void;
  onPick: (key: ActionKey) => void;
  onKeep: () => void;
}

export function BlockActionsMenu({ menu, onHover, onPick, onKeep }: ActionsProps) {
  return (
    <div
      className="docs-block-menu docs-block-actions-menu"
      role="menu"
      aria-label={DOCS_COPY.docsBlockActionsLabel}
      style={{ left: menu.x, top: menu.y }}
      onMouseDown={(e) => e.preventDefault()}
      onMouseEnter={onKeep}
    >
      {ACTION_KEYS.map((key, i) => (
        <button
          key={key}
          type="button"
          role="menuitem"
          className={`docs-slash-item${i === menu.active ? ' is-active' : ''}${key === 'delete' ? ' is-danger' : ''}`}
          onMouseEnter={() => onHover(i)}
          onClick={() => onPick(key)}
        >
          {ACTION_LABEL[key]}
        </button>
      ))}
    </div>
  );
}
