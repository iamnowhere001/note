import { useState, type ReactNode } from 'react';
import { COPY } from '../copy.ts';
import type { TagMenuAction } from '../types.ts';
import { tagAncestors, type TagNode } from '../view.ts';
import { IconChevron, IconPin } from './Icon.tsx';
import { TagMenu } from './TagMenu.tsx';

interface Props {
  nodes: TagNode[];
  activeTag: string | null;
  onSelect: (key: string) => void;
  onTagAction: (key: string, action: TagMenuAction) => void;
}

function collectPinnedAncestors(nodes: TagNode[], out: Set<string>): void {
  for (const node of nodes) {
    if (node.pinned) for (const a of tagAncestors(node.key)) out.add(a);
    collectPinnedAncestors(node.children, out);
  }
}

/** 侧栏多级标签树：顶层默认展开、更深层默认折叠；激活标签与置顶标签的祖先链自动展开 */
export function TagTree({ nodes, activeTag, onSelect, onTagAction }: Props) {
  const [overrides, setOverrides] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  const ancestors = new Set(activeTag ? tagAncestors(activeTag) : []);
  collectPinnedAncestors(nodes, ancestors);

  const isOpen = (key: string, depth: number): boolean => {
    if (ancestors.has(key)) return true;
    const manual = overrides.get(key);
    if (manual !== undefined) return manual;
    return depth === 0;
  };

  const toggle = (key: string, depth: number) => {
    setOverrides((prev) => {
      const manual = prev.get(key);
      const open = ancestors.has(key) ? true : manual !== undefined ? manual : depth === 0;
      const next = new Map(prev);
      next.set(key, !open);
      return next;
    });
  };

  const render = (list: TagNode[], depth: number): ReactNode => (
    <ul className="flex flex-col gap-0.5">
      {list.map((node) => {
        const hasChildren = node.children.length > 0;
        const open = hasChildren && isOpen(node.key, depth);
        const active = activeTag === node.key;
        return (
          <li key={node.key}>
            <div className="tag-row" style={{ paddingLeft: `${depth * 12}px` }}>
              {hasChildren ? (
                <button
                  type="button"
                  className="tag-caret"
                  aria-expanded={open}
                  aria-label={`${open ? COPY.tagCollapse : COPY.tagExpand} ${node.name}`}
                  onClick={() => toggle(node.key, depth)}
                >
                  <IconChevron className={`transition-transform duration-150 ${open ? 'rotate-90' : ''}`} />
                </button>
              ) : (
                <span className="tag-caret" aria-hidden="true" />
              )}
              <button
                type="button"
                onClick={() => onSelect(node.key)}
                title={`#${node.name}`}
                className={`tag-item ${active ? 'is-active' : ''}`}
              >
                <span className="truncate">
                  {node.icon ? (
                    <span className="tag-glyph" aria-hidden="true">
                      {node.icon}
                    </span>
                  ) : (
                    <span className="mr-0.5 text-[var(--accent)] opacity-70">#</span>
                  )}
                  {node.segment}
                </span>
                <span className="tag-row-meta">
                  {node.pinned && <IconPin size={11} className="tag-pin" />}
                  <span className="tabular text-[11px] opacity-70">{node.totalCount}</span>
                </span>
              </button>
              <TagMenu node={node} onAction={onTagAction} />
            </div>
            {open && render(node.children, depth + 1)}
          </li>
        );
      })}
    </ul>
  );

  return render(nodes, 0);
}
