/** 文档大纲（M67-02 / M75-01 / M87-01 / M97-02）：嵌套分组可折叠、滚动高亮当前标题、点击平滑滚动与回到顶部；折叠状态不持久化。 */
import { useCallback, useEffect, useMemo, useState, type MouseEvent } from 'react';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { buildOutlineTree, outlineAncestors, outlineGroupIds, pickActiveHeading, type OutlineEntry, type OutlineNode } from '../../domain/docs/outline.ts';
import { IconCaret, IconChevron, IconEye, IconEyeOff } from '../icons/Icon.tsx';

/** 全部折叠 / 展开图标：两行「小三角 + 横线」，对齐参考图的列表折叠图标 */
function OutlineFoldIcon() {
  return (
    <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 6.5 9 9l-4 2.5zM5 14.5 9 17l-4 2.5z" fill="currentColor" stroke="none" />
      <path d="M12 9h7M12 17h7" />
    </svg>
  );
}

interface Props {
  toc: OutlineEntry[];
  open: boolean;
  onToggle: () => void;
  /** 标题锚点链接（用于可复制/中键打开的正确路由地址） */
  docHrefForSlug: (slug: string) => string;
}

const TOP_OFFSET = 120;

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface GroupProps {
  nodes: readonly OutlineNode[];
  active: string | null;
  collapsed: ReadonlySet<string>;
  onToggleGroup: (id: string) => void;
  onJump: (e: MouseEvent<HTMLAnchorElement>, id: string) => void;
  docHrefForSlug: (slug: string) => string;
}

function OutlineGroup({ nodes, active, collapsed, onToggleGroup, onJump, docHrefForSlug }: GroupProps) {
  return (
    <>
      {nodes.map((node) => {
        const entry = node.entry;
        const hasChildren = node.children.length > 0;
        const expanded = hasChildren && !collapsed.has(entry.id);
        return (
          <li
            key={entry.id}
            className={active === entry.id ? 'docs-outline-item is-active' : 'docs-outline-item'}
            data-depth={entry.depth}
            data-has-children={hasChildren ? 'true' : undefined}
          >
            <div className="docs-outline-row">
              {hasChildren ? (
                <button
                  type="button"
                  className="docs-outline-caret"
                  aria-expanded={expanded}
                  aria-label={expanded ? DOCS_COPY.outlineGroupCollapse(entry.text) : DOCS_COPY.outlineGroupExpand(entry.text)}
                  title={expanded ? DOCS_COPY.outlineGroupCollapse(entry.text) : DOCS_COPY.outlineGroupExpand(entry.text)}
                  onClick={() => onToggleGroup(entry.id)}
                >
                  <IconCaret size={9} className={expanded ? undefined : 'is-collapsed'} />
                </button>
              ) : (
                <span className="docs-outline-caret-space" aria-hidden="true" />
              )}
              <a
                href={docHrefForSlug(entry.id)}
                aria-current={active === entry.id ? 'location' : undefined}
                title={entry.text}
                onClick={(e) => onJump(e, entry.id)}
              >
                {entry.text}
              </a>
            </div>
            {expanded ? (
              <ul className="docs-outline-list docs-outline-children">
                <OutlineGroup
                  nodes={node.children}
                  active={active}
                  collapsed={collapsed}
                  onToggleGroup={onToggleGroup}
                  onJump={onJump}
                  docHrefForSlug={docHrefForSlug}
                />
              </ul>
            ) : null}
          </li>
        );
      })}
    </>
  );
}

export function DocsOutline({ toc, open, onToggle, docHrefForSlug }: Props) {
  const [active, setActive] = useState<string | null>(toc[0]?.id ?? null);
  const [showBackTop, setShowBackTop] = useState(false);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());
  const tree = useMemo(() => buildOutlineTree(toc), [toc]);
  const groupIds = useMemo(() => outlineGroupIds(toc), [toc]);
  const allCollapsed = groupIds.length > 0 && groupIds.every((id) => collapsed.has(id));
  const toggleAllGroups = useCallback(() => {
    setCollapsed(allCollapsed ? new Set() : new Set(groupIds));
  }, [allCollapsed, groupIds]);

  useEffect(() => {
    setActive(toc[0]?.id ?? null);
    if (toc.length === 0) return;
    // 每次 toc 变化后解析一次标题元素；滚动帧只做测量，不再逐标题 getElementById
    const els = toc.map((entry) => document.getElementById(entry.id));
    let frame = 0;
    const update = () => {
      const tops = els.map((el) => (el ? el.getBoundingClientRect().top : null));
      const next = pickActiveHeading(toc, tops, TOP_OFFSET);
      setActive((prev) => (prev === next ? prev : next));
    };
    const onScroll = () => {
      if (frame !== 0) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        update();
      });
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      if (frame !== 0) window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [toc]);

  // 当前标题换到被折叠分组里的子标题时自动展开其祖先（用户手动折叠当前分组时不重开）
  useEffect(() => {
    if (!active) return;
    const ancestors = outlineAncestors(toc, active);
    if (ancestors.length === 0) return;
    setCollapsed((prev) => {
      if (!ancestors.some((id) => prev.has(id))) return prev;
      const next = new Set(prev);
      for (const id of ancestors) next.delete(id);
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // 回到顶部（P1-2）：滚动超过一屏才出现
  useEffect(() => {
    const update = () => {
      const next = window.scrollY > window.innerHeight;
      setShowBackTop((prev) => (prev === next ? prev : next));
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  const jump = useCallback((e: MouseEvent<HTMLAnchorElement>, id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
    setActive(id);
  }, []);

  const toggleGroup = useCallback((id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const backToTop = () => {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };

  return (
    <aside className="docs-outline" aria-label={DOCS_COPY.outlineTitle}>
      <div className="docs-outline-head">
        <span className="docs-outline-title">{DOCS_COPY.outlineTitle}</span>
        <div className="docs-outline-actions">
          <button
            type="button"
            className="docs-outline-toggle"
            aria-expanded={open}
            aria-label={open ? DOCS_COPY.outlineCollapse : DOCS_COPY.outlineExpand}
            title={open ? DOCS_COPY.outlineCollapse : DOCS_COPY.outlineExpand}
            onClick={onToggle}
          >
            {open ? <IconEyeOff size={16} /> : <IconEye size={16} />}
          </button>
          {open && groupIds.length > 0 ? (
            <button
              type="button"
              className="docs-outline-fold-all"
              aria-label={allCollapsed ? DOCS_COPY.docsExpandAll : DOCS_COPY.docsCollapseAll}
              title={allCollapsed ? DOCS_COPY.docsExpandAll : DOCS_COPY.docsCollapseAll}
              onClick={toggleAllGroups}
            >
              <OutlineFoldIcon />
            </button>
          ) : null}
        </div>
      </div>
      {toc.length === 0 ? (
        <div className="docs-outline-empty">{DOCS_COPY.outlineEmpty}</div>
      ) : (
        open && (
          <>
            <nav className="docs-outline-nav" aria-label={DOCS_COPY.outlineTitle}>
              <ul className="docs-outline-list">
                <OutlineGroup
                  nodes={tree}
                  active={active}
                  collapsed={collapsed}
                  onToggleGroup={toggleGroup}
                  onJump={jump}
                  docHrefForSlug={docHrefForSlug}
                />
              </ul>
            </nav>
            {showBackTop ? (
              <button type="button" className="docs-outline-backtop" onClick={backToTop}>
                <IconChevron size={11} className="docs-outline-backtop-icon" />
                {DOCS_COPY.docsOutlineBackTop}
              </button>
            ) : null}
          </>
        )
      )}
    </aside>
  );
}