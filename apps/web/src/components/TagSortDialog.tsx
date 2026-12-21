import { useEffect, useMemo, useRef, useState, type DragEvent as ReactDragEvent, type ReactNode } from 'react';
import { COPY, tagSortMoved } from '../design/copy.ts';
import type { TagNode } from '../domain/notes/view.ts';
import {
  canDropTag,
  canMoveTag,
  defaultSortTree,
  moveTagBy,
  moveTagTo,
  orderFromSortTree,
  sameSortTree,
  siblingIndexOf,
  toSortTree,
  type SortNode,
} from '../domain/tags/tagSort.ts';
import { DialogShell } from './DialogShell.tsx';
import { IconCaret, IconChevron, IconGrip, IconPin } from './Icon.tsx';

interface Props {
  nodes: TagNode[];
  onClose: () => void;
  /** order 为 null 表示恢复默认（清除自定义顺序） */
  onSave: (order: Record<string, number> | null) => void;
}

type DropPos = 'before' | 'after';

/** 标签排序弹窗：同级拖拽/上下移动、展开子级单独排序、恢复默认；保存才写入元数据 */
export function TagSortDialog({ nodes, onClose, onSave }: Props) {
  const initial = useMemo(() => toSortTree(nodes), [nodes]);
  const fallback = useMemo(() => defaultSortTree(nodes), [nodes]);
  const [tree, setTree] = useState<SortNode[]>(initial);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ key: string; pos: DropPos } | null>(null);
  const [announce, setAnnounce] = useState('');
  const handles = useRef(new Map<string, HTMLButtonElement>());

  useEffect(() => {
    handles.current.values().next().value?.focus();
  }, []);

  const isDefault = sameSortTree(tree, fallback);

  const toggle = (key: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const moveBy = (key: string, name: string, delta: -1 | 1) => {
    const next = moveTagBy(tree, key, delta);
    if (next === tree) return;
    setTree(next);
    const idx = siblingIndexOf(next, key);
    if (idx >= 0) setAnnounce(tagSortMoved(name, idx + 1));
    requestAnimationFrame(() => handles.current.get(key)?.focus());
  };

  const resetDefault = () => {
    setTree(fallback);
    setExpanded(new Set());
    setDragKey(null);
    setDrop(null);
    setAnnounce(COPY.tagSortReset);
  };

  const save = () => {
    onSave(isDefault ? null : orderFromSortTree(tree));
    onClose();
  };

  const onDragStart = (e: ReactDragEvent, key: string) => {
    setDragKey(key);
    e.dataTransfer.effectAllowed = 'move';
    try {
      e.dataTransfer.setData('text/plain', key);
    } catch {
      // 个别环境 dataTransfer 只读；拖拽状态已记录在组件内
    }
  };

  const onDragOver = (e: ReactDragEvent<HTMLDivElement>, key: string) => {
    if (!dragKey || !canDropTag(tree, dragKey, key)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const rect = e.currentTarget.getBoundingClientRect();
    const pos: DropPos = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
    if (!drop || drop.key !== key || drop.pos !== pos) setDrop({ key, pos });
  };

  const onDrop = (e: ReactDragEvent, key: string) => {
    e.preventDefault();
    if (dragKey && canDropTag(tree, dragKey, key)) {
      const rect = e.currentTarget.getBoundingClientRect();
      const pos: DropPos = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
      const next = moveTagTo(tree, dragKey, key, pos);
      if (next !== tree) setTree(next);
    }
    setDragKey(null);
    setDrop(null);
  };

  const endDrag = () => {
    setDragKey(null);
    setDrop(null);
  };

  const renderRows = (list: SortNode[], depth: number): ReactNode =>
    list.map((node) => {
      const hasChildren = node.children.length > 0;
      const open = expanded.has(node.key);
      const dropCls = drop?.key === node.key ? ` is-drop-${drop.pos}` : '';
      return (
        <li key={node.key} className="sort-node">
          <div
            className={`sort-item${dragKey === node.key ? ' is-dragging' : ''}${dropCls}`}
            style={{ paddingLeft: 6 + depth * 16 }}
            draggable
            onDragStart={(e) => onDragStart(e, node.key)}
            onDragOver={(e) => onDragOver(e, node.key)}
            onDrop={(e) => onDrop(e, node.key)}
            onDragEnd={endDrag}
          >
            <button
              type="button"
              ref={(el) => {
                if (el) handles.current.set(node.key, el);
                else handles.current.delete(node.key);
              }}
              className="sort-handle"
              aria-label={`${COPY.tagSortDrag}：${node.name}`}
              title={COPY.tagSortDrag}
              onKeyDown={(e) => {
                if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  moveBy(node.key, node.name, -1);
                } else if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  moveBy(node.key, node.name, 1);
                }
              }}
            >
              <IconGrip />
            </button>
            {hasChildren ? (
              <button
                type="button"
                className="sort-caret"
                aria-expanded={open}
                aria-label={`${open ? COPY.tagCollapse : COPY.tagExpand} ${node.name}`}
                onClick={() => toggle(node.key)}
              >
                <IconCaret />
              </button>
            ) : (
              <span className="sort-caret" aria-hidden="true" />
            )}
            <span className="sort-label">
              {node.icon ? (
                <span className="tag-glyph" aria-hidden="true">
                  {node.icon}
                </span>
              ) : (
                <span className="tag-hash" aria-hidden="true">
                  #
                </span>
              )}
              <span className="tag-name">{node.segment}</span>
            </span>
            {node.pinned && <IconPin size={11} className="tag-pin" />}
            <span className="sort-moves">
              <button
                type="button"
                className="sort-move"
                aria-label={`${COPY.tagSortUp}：${node.name}`}
                title={COPY.tagSortUp}
                disabled={!canMoveTag(tree, node.key, -1)}
                onClick={() => moveBy(node.key, node.name, -1)}
              >
                <IconChevron size={12} className="sort-up" />
              </button>
              <button
                type="button"
                className="sort-move"
                aria-label={`${COPY.tagSortDown}：${node.name}`}
                title={COPY.tagSortDown}
                disabled={!canMoveTag(tree, node.key, 1)}
                onClick={() => moveBy(node.key, node.name, 1)}
              >
                <IconChevron size={12} className="sort-down" />
              </button>
            </span>
          </div>
          {hasChildren && open && <ul className="sort-children">{renderRows(node.children, depth + 1)}</ul>}
        </li>
      );
    });

  return (
    <DialogShell title={COPY.tagSortTitle} onClose={onClose} panelClassName="tag-sort-panel">
      <p className="sort-hint">{COPY.tagSortHint}</p>
      <ul className="sort-list">{renderRows(tree, 0)}</ul>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
      <div className="sort-foot">
        <button type="button" className="btn btn-text btn-sm" onClick={resetDefault} disabled={isDefault}>
          {COPY.tagSortReset}
        </button>
        <div className="sort-foot-actions">
          <button type="button" className="btn btn-line btn-sm" onClick={onClose}>
            {COPY.cancel}
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={save}>
            {COPY.tagSortSave}
          </button>
        </div>
      </div>
    </DialogShell>
  );
}
