import { memo, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { TagMenuAction } from '../../types.ts';
import type { TagNode } from '../../domain/notes/view.ts';
import {
  autoOpenKeys,
  expandActiveChain,
  isTagOpen,
  loadTagOverrides,
  saveTagOverrides,
  setTagOpen,
  type TagOverrides,
} from '../../domain/tags/tagTreeState.ts';
import { IconCaret, IconPin } from '../icons/Icon.tsx';
import { PresetIcon } from '../ui/PresetIcon.tsx';
import { hasPresetGlyph } from '../ui/presetGlyphs.ts';
import { TagMenu } from './TagMenu.tsx';

interface Props {
  nodes: TagNode[];
  activeTag: string | null;
  onSelect: (key: string) => void;
  onTagAction: (key: string, action: TagMenuAction) => void;
  /** 搜索过滤中的查询串：非空时全部展开、显示命中高亮并禁用折叠 */
  query?: string;
  /** 命中标签 key（用于高亮命中段名） */
  matched?: ReadonlySet<string>;
  /** 置顶分组已单独成块：行内不再重复显示图钉 */
  hidePin?: boolean;
}

interface TreeState {
  overrides: TagOverrides;
  activeTag: string | null;
}

function highlightNeedleOf(query: string | undefined): string {
  if (!query) return '';
  const norm = query.normalize('NFKC').trim().toLowerCase().replace(/^#+/u, '');
  if (!norm) return '';
  return norm.includes('/') ? (norm.split('/').pop() ?? '') : norm;
}

function Highlight({ text, needle }: { text: string; needle: string }) {
  if (!needle) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(needle);
  if (idx < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="tag-mark">{text.slice(idx, idx + needle.length)}</mark>
      {text.slice(idx + needle.length)}
    </>
  );
}

/** 侧栏多级标签树：顶层默认展开、更深层默认折叠；激活祖先链自动展开且可手动收起；支持搜索高亮与方向键导航 */
function TagTreeInner({ nodes, activeTag, onSelect, onTagAction, query, matched, hidePin }: Props) {
  const [treeState, setTreeState] = useState<TreeState>(() => ({
    overrides: expandActiveChain(loadTagOverrides(), activeTag),
    activeTag,
  }));
  const [tip, setTip] = useState<{ text: string; left: number; top: number } | null>(null);
  const rootRef = useRef<HTMLUListElement>(null);
  const itemRefs = useRef(new Map<string, HTMLButtonElement>());
  const filtering = !!query && query.trim().length > 0;
  const needle = filtering ? highlightNeedleOf(query) : '';

  // 激活标签变化时同步展开它的祖先链（渲染期更新，避免先折叠一帧再展开导致滚动定位失效）
  let overrides = treeState.overrides;
  if (treeState.activeTag !== activeTag) {
    overrides = expandActiveChain(treeState.overrides, activeTag);
    setTreeState({ overrides, activeTag });
  }

  const autoOpen = useMemo(() => autoOpenKeys(activeTag), [activeTag]);

  useEffect(() => {
    saveTagOverrides(overrides);
  }, [overrides]);

  useEffect(() => {
    if (!activeTag) return;
    itemRefs.current.get(activeTag)?.scrollIntoView({ block: 'nearest' });
  }, [activeTag]);

  useEffect(() => {
    if (!tip) return;
    const hide = () => setTip(null);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, [tip]);

  const isOpen = (key: string, depth: number): boolean =>
    isTagOpen(key, depth, { filtering, overrides, autoOpen });

  const toggle = (key: string, depth: number) => {
    setTreeState((prev) => {
      const open = isTagOpen(key, depth, { filtering, overrides: prev.overrides, autoOpen });
      return { overrides: setTagOpen(prev.overrides, key, !open), activeTag: prev.activeTag };
    });
  };

  const focusKey = (key: string) => itemRefs.current.get(key)?.focus();
  const visibleItems = () =>
    [...(rootRef.current?.querySelectorAll<HTMLButtonElement>('.tag-item') ?? [])];

  const onItemKeyDown = (
    e: ReactKeyboardEvent<HTMLButtonElement>,
    node: TagNode,
    depth: number,
    open: boolean,
  ) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const hasChildren = node.children.length > 0;
    const parentKey = node.key.includes('/') ? node.key.slice(0, node.key.lastIndexOf('/')) : null;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const items = visibleItems();
      const idx = items.indexOf(e.currentTarget);
      items[idx + (e.key === 'ArrowDown' ? 1 : -1)]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      visibleItems()[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      const items = visibleItems();
      items[items.length - 1]?.focus();
    } else if (e.key === 'ArrowRight') {
      if (!hasChildren) return;
      e.preventDefault();
      if (!open && !filtering) toggle(node.key, depth);
      else focusKey(node.children[0]!.key);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (open && hasChildren && !filtering) toggle(node.key, depth);
      else if (parentKey) focusKey(parentKey);
    }
  };

  const showTip = (name: string, el: HTMLButtonElement) => {
    const label = el.querySelector<HTMLElement>('.tag-name');
    if (!label || label.scrollWidth <= label.clientWidth + 1) {
      setTip(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    const maxW = 260;
    const top = rect.bottom + 6 + 30 > window.innerHeight ? Math.max(8, rect.top - 32) : rect.bottom + 6;
    setTip({
      text: `#${name}`,
      left: Math.max(8, Math.min(rect.left + 4, window.innerWidth - maxW - 8)),
      top,
    });
  };

  const render = (list: TagNode[], depth: number, className: string): ReactNode => (
    <ul ref={depth === 0 ? rootRef : undefined} className={className}>
      {list.map((node) => {
        const hasChildren = node.children.length > 0;
        const caret = hasChildren && !filtering;
        const open = hasChildren && isOpen(node.key, depth);
        const active = activeTag === node.key;
        return (
          <li key={node.key} className="tag-node">
            <div className={`tag-row${active ? ' is-active' : ''}${caret ? ' has-kids' : ''}`}>
              <button
                ref={(el) => {
                  if (el) itemRefs.current.set(node.key, el);
                  else itemRefs.current.delete(node.key);
                }}
                type="button"
                onClick={() => {
                  // 带子级的父标签：整行既是展开/收起开关，也选中该标签进入标签页；叶子与搜索过滤中只进入标签页
                  if (caret) toggle(node.key, depth);
                  onSelect(node.key);
                }}
                onKeyDown={(e) => onItemKeyDown(e, node, depth, open)}
                onMouseEnter={(e) => showTip(node.name, e.currentTarget)}
                onMouseLeave={() => setTip(null)}
                onFocus={(e) => showTip(node.name, e.currentTarget)}
                onBlur={() => setTip(null)}
                aria-current={active ? 'page' : undefined}
                aria-expanded={caret ? open : undefined}
                className="tag-item"
              >
                <span className="tag-item-label">
                  <span className="tag-lead">
                    {node.icon ? (
                      <span className="tag-glyph" aria-hidden="true">
                        {hasPresetGlyph(node.icon) ? (
                          <>
                            <PresetIcon icon={node.icon} size={16} />
                            <span className="sr-only">{node.icon}</span>
                          </>
                        ) : (
                          node.icon
                        )}
                      </span>
                    ) : (
                      <span className="tag-hash" aria-hidden="true">
                        #
                      </span>
                    )}
                  </span>
                  {caret && (
                    <span className="tag-caret" aria-hidden="true">
                      <IconCaret size={10} />
                    </span>
                  )}
                  <span className="tag-name">
                    <Highlight text={node.segment} needle={matched?.has(node.key) ? needle : ''} />
                  </span>
                </span>
                <span className="tag-row-meta">
                  {node.pinned && !hidePin && <IconPin size={11} className="tag-pin" />}
                  <span className="tag-count tabular">{node.totalCount}</span>
                </span>
              </button>
              <TagMenu node={node} onAction={onTagAction} />
            </div>
            {open && render(node.children, depth + 1, 'tag-children')}
          </li>
        );
      })}
    </ul>
  );

  return (
    <>
      {render(nodes, 0, 'tag-list')}
      {tip &&
        createPortal(
          <div className="tag-tip" role="tooltip" style={{ left: tip.left, top: tip.top }}>
            {tip.text}
          </div>,
          document.body,
        )}
    </>
  );
}

export const TagTree = memo(TagTreeInner);
