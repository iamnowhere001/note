/** 文档树（M68-01 / M73-01）：键盘 roving、原生拖拽落点 before/after/inside、触屏长按上下拖动排序、悬停 500ms 展开、行内重命名与删除确认、节点菜单。 */
import { memo, useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { LocalDoc } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { docsDocHash } from '../../app/router.ts';
import { sortedTree } from '../../domain/docs/kbView.ts';
import { canMoveDoc, siblingsOf, type DocTreeNode, type DropPosition } from '../../domain/docs/tree.ts';
import { IconChevron, IconEdit, IconLink, IconMore, IconMove, IconPin, IconTrash } from '../Icon.tsx';
import { IconPlus } from '../IconDocs.tsx';
import { DocsMenu, type DocsMenuItem } from './DocsMenu.tsx';
import { sameTreeProps, type DocsTreeProps } from './docsTreeMemo.ts';
import { useTreePointerDrag } from './useTreePointerDrag.ts';

interface Row {
  node: DocTreeNode;
  hasChildren: boolean;
  expanded: boolean;
}

const HOVER_EXPAND_MS = 500;

function DocsTreeInner({ kbId, docs, sortKey, currentDocId, visibleIds, treeState, actions, onNavigate, onOpenMove, onSortModeChange }: DocsTreeProps) {
  const tree = useMemo(() => sortedTree(docs, kbId, sortKey), [docs, kbId, sortKey]);
  const manual = sortKey === 'manual';
  const { expanded, expand, toggle } = treeState;
  const searching = visibleIds !== null;
  const rows = useMemo(() => {
    const out: Row[] = [];
    const walk = (nodes: DocTreeNode[]) => {
      for (const n of nodes) {
        if (searching && !visibleIds.has(n.doc.id)) continue;
        const isExpanded = searching || expanded.has(n.doc.id);
        out.push({ node: n, hasChildren: n.children.length > 0, expanded: isExpanded });
        if (isExpanded) walk(n.children);
      }
    };
    walk(tree.roots);
    return out;
  }, [tree, searching, visibleIds, expanded]);

  // 手动排序下每行菜单的「上移 / 下移」禁用态：按树结构一次算出同级首尾，避免每行重复 siblingsOf（O(N²)）
  const siblingBounds = useMemo(() => {
    const out = new Map<string, { first: string; last: string }>();
    const visit = (nodes: DocTreeNode[]): void => {
      const first = nodes[0]?.doc.id;
      const last = nodes[nodes.length - 1]?.doc.id;
      if (first === undefined || last === undefined) return;
      for (const n of nodes) {
        out.set(n.doc.id, { first, last });
        visit(n.children);
      }
    };
    visit(tree.roots);
    return out;
  }, [tree]);

  const containerRef = useRef<HTMLDivElement>(null);
  const [activeId, setActiveId] = useState<string | null>(rows[0]?.node.doc.id ?? null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ id: string; position: DropPosition } | null>(null);

  // 触屏长按拖动排序（鼠标仍走下面原生 HTML5 拖拽）；非手动排序落下后切回手动
  const pointerDrag = useTreePointerDrag({
    containerRef,
    docs,
    kbId,
    disabled: renamingId !== null || confirmingId !== null,
    onDrop: (movedId, targetId, position) => {
      if (actions.dropDoc(kbId, sortKey, movedId, targetId, position) && sortKey !== 'manual') onSortModeChange('manual');
    },
  });

  useEffect(() => {
    if (activeId !== null && rows.some((r) => r.node.doc.id === activeId)) return;
    setActiveId(rows[0]?.node.doc.id ?? null);
  }, [activeId, rows]);

  const focusRow = useCallback((id: string | null) => {
    if (id === null) return;
    setActiveId(id);
    window.requestAnimationFrame(() => {
      const el = containerRef.current?.querySelector<HTMLElement>(`[data-doc-row="${id}"]`);
      el?.focus({ preventScroll: false });
    });
  }, []);

  // 拖拽悬停 500ms 展开目标并滚入可见
  useEffect(() => {
    if (!dragId || !dropTarget || dropTarget.position !== 'inside') return;
    const node = tree.byId.get(dropTarget.id);
    if (!node || node.children.length === 0 || expanded.has(dropTarget.id)) return;
    const timer = window.setTimeout(() => {
      expand([dropTarget.id]);
      const el = containerRef.current?.querySelector<HTMLElement>(`[data-doc-row="${dropTarget.id}"]`);
      el?.scrollIntoView({ block: 'nearest' });
    }, HOVER_EXPAND_MS);
    return () => window.clearTimeout(timer);
  }, [dragId, dropTarget, tree, expanded, expand]);

  const startRename = (doc: LocalDoc) => {
    setRenamingId(doc.id);
    setRenameValue(doc.title);
    setConfirmingId(null);
    window.requestAnimationFrame(() => {
      const input = containerRef.current?.querySelector<HTMLInputElement>('.docs-tree-rename');
      input?.focus();
      input?.select();
    });
  };

  const commitRename = (docId: string) => {
    actions.renameDoc(docId, renameValue);
    setRenamingId(null);
    focusRow(docId);
  };

  const createChild = (doc: LocalDoc) => {
    try {
      const child = actions.createDocIn(kbId, doc.id);
      expand([doc.id]);
      onNavigate(docsDocHash(kbId, child.id));
    } catch {
      /* 父文档已不存在时由页面状态兜底 */
    }
  };

  const moveBySibling = (doc: LocalDoc, delta: -1 | 1) => {
    const sibs = siblingsOf(docs, kbId, doc.parentId);
    const from = sibs.findIndex((s) => s.id === doc.id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= sibs.length) return;
    const ids = sibs.map((s) => s.id);
    [ids[from], ids[to]] = [ids[to]!, ids[from]!];
    actions.reorderDocs(kbId, doc.parentId, ids);
    focusRow(doc.id);
  };

  const dropAt = (movedId: string, targetId: string, position: DropPosition) => {
    if (actions.dropDoc(kbId, sortKey, movedId, targetId, position) && sortKey !== 'manual') onSortModeChange('manual');
  };

  const onRowKeyDown = (e: ReactKeyboardEvent<HTMLElement>, row: Row, idx: number) => {
    const id = row.node.doc.id;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = rows[(idx + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length];
      focusRow(next?.node.doc.id ?? null);
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      focusRow((e.key === 'Home' ? rows[0] : rows[rows.length - 1])?.node.doc.id ?? null);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (row.hasChildren && !row.expanded) toggle(id);
      else if (row.hasChildren && row.expanded) focusRow(row.node.children[0]?.doc.id ?? null);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (row.hasChildren && row.expanded) toggle(id);
      else if (row.node.doc.parentId) focusRow(row.node.doc.parentId);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      onNavigate(docsDocHash(kbId, id));
    } else if (e.key === 'F2') {
      e.preventDefault();
      startRename(row.node.doc);
    } else if (e.key === 'Delete') {
      e.preventDefault();
      setConfirmingId(id);
    }
  };

  const computeDrop = (e: DragEvent<HTMLElement>, row: Row): { id: string; position: DropPosition } | null => {
    if (!dragId || dragId === row.node.doc.id) return null;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = rect.height > 0 ? (e.clientY - rect.top) / rect.height : 0.5;
    const doc = row.node.doc;
    if (ratio >= 0.28 && ratio <= 0.72 && canMoveDoc(docs, dragId, doc.id, kbId).ok) {
      return { id: doc.id, position: 'inside' };
    }
    const position: DropPosition = ratio < 0.5 ? 'before' : 'after';
    return canMoveDoc(docs, dragId, doc.parentId, kbId).ok ? { id: doc.id, position } : null;
  };

  if (rows.length === 0) {
    return (
      <div className="docs-tree-empty">
        <p className="docs-tree-empty-title">{DOCS_COPY.docsTreeEmpty}</p>
        <p>{DOCS_COPY.docsTreeEmptyHint}</p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="docs-tree"
      role="tree"
      aria-label={DOCS_COPY.docsTreeLabel}
      onKeyDown={(e) => {
        if (renamingId !== null || confirmingId !== null) return;
        if (e.key === 'Escape') {
          setDropTarget(null);
          setDragId(null);
        }
      }}
    >
      {rows.map((row, idx) => {
        const doc = row.node.doc;
        const level = row.node.depth;
        const active = doc.id === (activeId ?? rows[0]?.node.doc.id);
        const isRenaming = renamingId === doc.id;
        const isConfirming = confirmingId === doc.id;
        const childCount = row.node.children.length;
        const bounds = siblingBounds.get(doc.id);
        // 菜单项仅在「…」真正展开时构建，行渲染不再为每个节点预建图标与闭包
        const items = (): DocsMenuItem[] => [
          { key: 'child', label: DOCS_COPY.docsNewChildDoc, icon: <IconPlus size={14} />, onSelect: () => createChild(doc) },
          { key: 'rename', label: DOCS_COPY.docsRename, icon: <IconEdit size={15} />, onSelect: () => startRename(doc) },
          {
            key: 'pin',
            label: doc.pinned ? DOCS_COPY.docsUnpin : DOCS_COPY.docsPin,
            icon: <IconPin size={15} />,
            onSelect: () => actions.pinDoc(doc.id, !doc.pinned),
          },
          { key: 'move', label: DOCS_COPY.docsTreeMove, icon: <IconMove size={15} />, onSelect: () => onOpenMove(doc) },
          {
            key: 'copy',
            label: DOCS_COPY.docsTreeCopyLink,
            icon: <IconLink size={15} />,
            onSelect: () => void actions.copyDocLink(kbId, doc.id),
          },
          ...(manual
            ? [
                { key: 'up', label: DOCS_COPY.docsMoveUp, disabled: idx === 0 || bounds?.first === doc.id, onSelect: () => moveBySibling(doc, -1) },
                { key: 'down', label: DOCS_COPY.docsMoveDown, disabled: bounds?.last === doc.id, onSelect: () => moveBySibling(doc, 1) },
              ]
            : []),
          { key: 'delete', label: DOCS_COPY.docsDelete, icon: <IconTrash size={15} />, danger: true, onSelect: () => setConfirmingId(doc.id) },
        ];
        const pointerTarget = pointerDrag.target?.id === doc.id ? pointerDrag.target.position : null;
        const target = dropTarget?.id === doc.id ? dropTarget.position : pointerTarget;
        const dragging = dragId === doc.id || pointerDrag.dragId === doc.id;
        const current = currentDocId === doc.id;
        return (
          <div key={doc.id} className="docs-tree-item">
            <div
              data-doc-row={doc.id}
              role="treeitem"
              aria-level={level}
              aria-expanded={row.hasChildren ? row.expanded : undefined}
              aria-selected={current}
              tabIndex={active ? 0 : -1}
              className={`docs-tree-row${current ? ' is-current' : ''}${target ? ` is-drop-${target}` : ''}${dragging ? ' is-dragging' : ''}`}
              style={{ paddingLeft: `${8 + Math.min(level - 1, 7) * 16}px` }}
              draggable={!isRenaming && !isConfirming}
              onFocus={() => setActiveId(doc.id)}
              onClick={() => {
                if (pointerDrag.shouldSuppressClick()) return;
                onNavigate(docsDocHash(kbId, doc.id));
              }}
              onPointerDown={(e) => pointerDrag.onRowPointerDown(e, doc.id)}
              onKeyDown={(e) => onRowKeyDown(e, row, idx)}
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', doc.id);
                setDragId(doc.id);
              }}
              onDragOver={(e) => {
                if (!dragId) return;
                const next = computeDrop(e, row);
                if (next) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                }
                setDropTarget((prev) => (prev?.id === next?.id && prev?.position === next?.position ? prev : next));
              }}
              onDrop={(e) => {
                e.preventDefault();
                const next = dropTarget ?? computeDrop(e, row);
                if (dragId && next) dropAt(dragId, next.id, next.position);
                setDragId(null);
                setDropTarget(null);
              }}
              onDragEnd={() => {
                setDragId(null);
                setDropTarget(null);
              }}
            >
              <button
                type="button"
                className={`docs-tree-caret${row.hasChildren ? '' : ' is-leaf'}`}
                tabIndex={-1}
                aria-label={row.expanded ? DOCS_COPY.docsCollapse : DOCS_COPY.docsExpand}
                aria-hidden={row.hasChildren ? undefined : true}
                onClick={(e) => {
                  e.stopPropagation();
                  if (row.hasChildren) toggle(doc.id);
                }}
              >
                {row.hasChildren ? <IconChevron size={12} className={row.expanded ? 'is-open' : ''} /> : null}
              </button>
              {isRenaming ? (
                <input
                  className="docs-tree-rename"
                  value={renameValue}
                  aria-label={DOCS_COPY.docsRename}
                  onChange={(e) => setRenameValue(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  onBlur={() => commitRename(doc.id)}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Enter') commitRename(doc.id);
                    else if (e.key === 'Escape') {
                      setRenamingId(null);
                      focusRow(doc.id);
                    }
                  }}
                />
              ) : (
                <span className="docs-tree-title" title={doc.title || DOCS_COPY.docsUnnamed}>
                  {doc.icon ? (
                    <span className="docs-tree-icon" aria-hidden="true">
                      {doc.icon}
                    </span>
                  ) : null}
                  {doc.pinned ? <IconPin size={12} className="docs-tree-pin" /> : null}
                  <span className="docs-tree-title-text">{doc.title || DOCS_COPY.docsUnnamed}</span>
                </span>
              )}
              <DocsMenu
                items={items}
                label={DOCS_COPY.docsNodeMenuLabel(doc.title || DOCS_COPY.docsUnnamed)}
                menuLabel={DOCS_COPY.docsNodeMenuLabel(doc.title || DOCS_COPY.docsUnnamed)}
                trigger={<IconMore size={15} />}
                triggerClassName="docs-icon-btn docs-tree-more"
                className="docs-tree-menu-wrap"
              />
            </div>
            {isConfirming ? (
              <div
                className="docs-tree-confirm"
                role="alertdialog"
                aria-label={DOCS_COPY.docsTreeDeleteConfirm(doc.title || DOCS_COPY.docsUnnamed, childCount)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    e.stopPropagation();
                    setConfirmingId(null);
                    focusRow(doc.id);
                  }
                }}
              >
                <p>{DOCS_COPY.docsTreeDeleteConfirm(doc.title || DOCS_COPY.docsUnnamed, childCount)}</p>
                <div className="docs-inline-confirm-actions">
                  <button
                    type="button"
                    className="btn btn-line btn-sm"
                    autoFocus
                    onClick={() => {
                      setConfirmingId(null);
                      focusRow(doc.id);
                    }}
                  >
                    {DOCS_COPY.docsCancel}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={() => {
                      setConfirmingId(null);
                      actions.deleteDoc(doc.id);
                      if (currentDocId === doc.id) onNavigate(`#/docs/${encodeURIComponent(kbId)}`);
                    }}
                  >
                    {DOCS_COPY.docsConfirmDelete}
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

export const DocsTree = memo(DocsTreeInner, sameTreeProps);
