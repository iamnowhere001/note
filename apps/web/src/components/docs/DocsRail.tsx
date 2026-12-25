/** 知识库左栏（M68-01 / 优化方案 P0-4 / M73-01）：返回总览、知识库切换器、库内搜索（⌘J）、新建/导入菜单、首页/目录导航（目录行含定位当前文档与全部折叠/展开）与文档目录树。 */
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import type { LocalDoc, LocalKb } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { docsDocHash, docsKbHash } from '../../app/router.ts';
import { resolveDocsKey } from '../../domain/docs/keys.ts';
import { modifierKeyLabel } from '../../domain/prefs/shortcutPrefs.ts';
import { searchTree, visibleKbs } from '../../domain/docs/kbView.ts';
import { ancestorsOf } from '../../domain/docs/tree.ts';
import type { DocsActions } from '../../hooks/useDocsActions.ts';
import type { DocsTreeUiState } from '../../hooks/useDocsTree.ts';
import { IconArrowLeft, IconChevron, IconClose, IconHome, IconList } from '../Icon.tsx';
import { IconDocs, IconFold, IconLocate, IconPlus } from '../IconDocs.tsx';
import { PresetIcon } from '../ui/PresetIcon.tsx';
import { DocsFlatList } from './DocsFlatList.tsx';
import { DocsMenu, type DocsMenuItem } from './DocsMenu.tsx';
import { DocsTree } from './DocsTree.tsx';

interface Props {
  kbs: readonly LocalKb[];
  docs: readonly LocalDoc[];
  kb: LocalKb;
  view: 'home' | 'toc' | 'doc';
  currentDocId: string | null;
  treeState: DocsTreeUiState;
  actions: DocsActions;
  onNavigate: (hash: string) => void;
  onOpenMove: (doc: LocalDoc) => void;
}

function DocsRailInner({ kbs, docs, kb, view, currentDocId, treeState, actions, onNavigate, onOpenMove }: Props) {
  const [query, setQuery] = useState('');
  const [railMode, setRailMode] = useState<'tree' | 'flat'>('tree');
  const scrollRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const restored = useRef(false);
  const mod = typeof navigator === 'undefined' ? '' : modifierKeyLabel(navigator.platform);

  const visible = useMemo(() => visibleKbs(kbs), [kbs]);
  const search = useMemo(() => (query.trim().length > 0 ? searchTree(docs, kb.id, query) : null), [docs, kb.id, query]);
  const visibleIds = search ? search.visible : null;

  // 当前文档的祖先自动展开
  useEffect(() => {
    if (currentDocId === null) return;
    const ids = ancestorsOf(docs, currentDocId).map((d) => d.id);
    if (ids.length > 0) treeState.expand(ids);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentDocId, kb.id]);

  // 库内搜索快捷键（P0-4）：⌘J / Ctrl+J 仅在知识库页聚焦左栏搜索；正在输入或编辑器内不拦截
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      const intent = resolveDocsKey(
        {
          key: e.key,
          metaKey: e.metaKey,
          ctrlKey: e.ctrlKey,
          shiftKey: e.shiftKey,
          altKey: e.altKey,
          composing: e.isComposing || e.keyCode === 229,
        },
        { reading: false, editing: false, kbPage: true, overlayOpen: false },
      );
      if (intent === 'kb-search') {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // 恢复树滚动位置（每库一次）
  useEffect(() => {
    if (restored.current || !scrollRef.current) return;
    restored.current = true;
    scrollRef.current.scrollTop = treeState.scrollTop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const kbItems: DocsMenuItem[] = visible.map((k) => ({
    key: k.id,
    label: k.title,
    meta: DOCS_COPY.docsKbDocCount(docs.filter((d) => d.kbId === k.id && d.deletedAt === null).length),
    icon: <PresetIcon icon={k.icon ?? '📘'} size={26} />,
    radio: true,
    checked: k.id === kb.id,
    onSelect: () => onNavigate(docsKbHash(k.id)),
  }));

  const createRootDoc = () => {
    try {
      const doc = actions.createDocIn(kb.id, null);
      onNavigate(docsDocHash(kb.id, doc.id));
    } catch {
      /* 知识库已被删除时由外层状态兜底 */
    }
  };

  const pickMarkdownFiles = () => fileInputRef.current?.click();

  const onMarkdownFilesPicked = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.currentTarget.files ?? []);
    e.currentTarget.value = '';
    if (picked.length === 0) return;
    void actions.importMarkdownFiles(kb.id, picked);
  };

  const newItems: DocsMenuItem[] = [
    { key: 'doc', label: DOCS_COPY.docsNewDoc, icon: <IconPlus size={14} />, onSelect: createRootDoc },
    { key: 'import', label: DOCS_COPY.docsImportMarkdown, icon: <IconDocs size={14} />, onSelect: pickMarkdownFiles },
  ];

  const docCount = docs.filter((d) => d.kbId === kb.id && d.deletedAt === null).length;

  // 目录行「全部折叠 / 全部展开」：有效父文档组成的可折叠节点集合
  const parentIds = useMemo(() => {
    const alive = new Set<string>();
    for (const d of docs) if (d.kbId === kb.id && d.deletedAt === null) alive.add(d.id);
    const ids = new Set<string>();
    for (const d of docs) {
      if (d.kbId !== kb.id || d.deletedAt !== null || d.parentId === null) continue;
      if (alive.has(d.parentId)) ids.add(d.parentId);
    }
    return ids;
  }, [docs, kb.id]);
  const allCollapsed = parentIds.size > 0 && [...parentIds].every((id) => !treeState.expanded.has(id));
  const canToggleFold = parentIds.size > 0 && query.trim().length === 0;

  const toggleFoldAll = useCallback(() => {
    if (parentIds.size === 0) return;
    treeState.setExpanded(allCollapsed ? parentIds : []);
  }, [allCollapsed, parentIds, treeState]);

  // 参照语雀：定位到当前文档（展开祖先、清空搜索过滤并滚动居中）
  const locateCurrent = useCallback(() => {
    if (currentDocId === null) return;
    setQuery('');
    const ids = ancestorsOf(docs, currentDocId).map((d) => d.id);
    if (ids.length > 0) treeState.expand(ids);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const el = scrollRef.current?.querySelector<HTMLElement>(`[data-doc-row="${currentDocId}"]`);
        el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      });
    });
  }, [currentDocId, docs, treeState]);

  // 目录行整行点击打开「目录 / 全部文档」菜单：目录＝层级目录树并进入目录页；全部文档＝左栏平铺全部文档
  const dirItems: DocsMenuItem[] = [
    {
      key: 'toc',
      label: DOCS_COPY.docsKbNavToc,
      icon: <IconList size={14} />,
      radio: true,
      checked: railMode === 'tree',
      onSelect: () => {
        setRailMode('tree');
        if (view !== 'toc') onNavigate(docsKbHash(kb.id, 'toc'));
      },
    },
    {
      key: 'all',
      label: DOCS_COPY.docsAllDocs,
      icon: <IconDocs size={14} />,
      radio: true,
      checked: railMode === 'flat',
      onSelect: () => setRailMode('flat'),
    },
  ];

  const showFold = railMode === 'tree' && canToggleFold;
  const hasActions = currentDocId !== null || showFold;

  return (
    <div className="docs-rail-inner">
      <div className="docs-rail-top">
        <button
          type="button"
          className="docs-icon-btn"
          aria-label={DOCS_COPY.docsBackToOverview}
          title={DOCS_COPY.docsBackToOverview}
          onClick={() => onNavigate('#/docs')}
        >
          <IconArrowLeft size={15} />
        </button>
        <DocsMenu
          items={kbItems}
          label={DOCS_COPY.docsKbSwitcher}
          menuLabel={DOCS_COPY.docsKbSwitcher}
          width={300}
          align="start"
          itemHeight={52}
          menuClassName="docs-kb-switcher-menu"
          className="docs-kb-switcher"
          triggerClassName="docs-kb-switcher-btn"
          trigger={
            <>
              <PresetIcon icon={kb.icon ?? '📘'} size={24} />
              <span className="docs-kb-switcher-name">{kb.title}</span>
              <IconChevron size={12} className="docs-kb-switcher-caret" />
            </>
          }
        />
      </div>

      <div className="docs-rail-search-row">
        <label className="docs-rail-search">
          <span className="sr-only">{DOCS_COPY.docsKbSearchLabel}</span>
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={DOCS_COPY.docsKbSearchPlaceholder}
            aria-label={DOCS_COPY.docsKbSearchLabel}
            aria-keyshortcuts="Meta+J Control+J"
            className="field docs-filter-input"
          />
          {query.length > 0 ? (
            <button
              type="button"
              className="docs-filter-clear docs-rail-search-clear"
              aria-label={DOCS_COPY.docsKbSearchClear}
              title={DOCS_COPY.docsKbSearchClear}
              onClick={() => setQuery('')}
            >
              <IconClose size={12} />
            </button>
          ) : (
            <span className="kbd docs-rail-search-kbd" aria-hidden="true" title={DOCS_COPY.docsKbSearchShortcut(mod)}>
              {mod}J
            </span>
          )}
        </label>
        <DocsMenu
          items={newItems}
          label={DOCS_COPY.docsNewMenuLabel}
          menuLabel={DOCS_COPY.docsNewMenuLabel}
          trigger={<IconPlus size={16} />}
          triggerClassName="docs-rail-new"
          width={176}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept=".md,.markdown,text/markdown"
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={onMarkdownFilesPicked}
        />
      </div>

      <nav className="docs-rail-nav" aria-label={DOCS_COPY.docsKbNavLabel}>
        <a
          href={docsKbHash(kb.id)}
          className={`docs-rail-nav-item${view === 'home' ? ' is-active' : ''}`}
          aria-current={view === 'home' ? 'page' : undefined}
          onClick={(e) => {
            e.preventDefault();
            onNavigate(docsKbHash(kb.id));
          }}
        >
          <IconHome size={15} />
          {DOCS_COPY.docsKbNavHome}
        </a>
        <div className="docs-rail-nav-row">
          <DocsMenu
            items={dirItems}
            label={railMode === 'flat' ? DOCS_COPY.docsAllDocs : DOCS_COPY.docsKbNavToc}
            menuLabel={DOCS_COPY.docsKbNavToc}
            align="start"
            width={188}
            itemHeight={44}
            menuClassName="docs-rail-dir-menu"
            className="docs-rail-dir-wrap"
            triggerClassName={`docs-rail-nav-item docs-rail-dir-trigger${railMode === 'tree' && view === 'toc' ? ' is-active' : ''}${hasActions ? ' has-actions' : ''}`}
            trigger={
              <>
                {railMode === 'flat' ? <IconDocs size={15} /> : <IconList size={15} />}
                <span className="docs-rail-dir-label">{railMode === 'flat' ? DOCS_COPY.docsAllDocs : DOCS_COPY.docsKbNavToc}</span>
                <span className="docs-rail-count">{docCount}</span>
              </>
            }
          />
          {hasActions ? (
            <div className="docs-rail-nav-actions">
              {currentDocId !== null ? (
                <button
                  type="button"
                  className="docs-rail-nav-action"
                  aria-label={DOCS_COPY.docsLocateCurrent}
                  title={DOCS_COPY.docsLocateCurrent}
                  onClick={locateCurrent}
                >
                  <IconLocate size={15} />
                </button>
              ) : null}
              {showFold ? (
                <button
                  type="button"
                  className="docs-rail-nav-action"
                  aria-label={allCollapsed ? DOCS_COPY.docsExpandAll : DOCS_COPY.docsCollapseAll}
                  title={allCollapsed ? DOCS_COPY.docsExpandAll : DOCS_COPY.docsCollapseAll}
                  onClick={toggleFoldAll}
                >
                  <IconFold size={15} />
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </nav>

      <div
        ref={scrollRef}
        className="docs-tree-scroll"
        onScroll={(e) => treeState.setScrollTop(Math.round(e.currentTarget.scrollTop))}
      >
        {railMode === 'flat' ? (
          <DocsFlatList kbId={kb.id} docs={docs} currentDocId={currentDocId} query={query} onNavigate={onNavigate} />
        ) : search && search.visible.size === 0 ? (
          <div className="docs-tree-empty" role="status">
            <p className="docs-tree-empty-title">{DOCS_COPY.docsKbSearchEmpty}</p>
          </div>
        ) : (
          <DocsTree
            key={kb.id}
            kbId={kb.id}
            docs={docs}
            currentDocId={currentDocId}
            visibleIds={visibleIds}
            treeState={treeState}
            actions={actions}
            onNavigate={onNavigate}
            onOpenMove={onOpenMove}
          />
        )}
      </div>
    </div>
  );
}

export const DocsRail = memo(DocsRailInner);
