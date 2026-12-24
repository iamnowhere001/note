/** 知识库左栏（M68-01）：返回总览、知识库切换器、库内搜索、新建文档、首页/目录导航、排序菜单与文档树。 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { DocsStore, LocalDoc, LocalKb } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { docsDocHash, docsKbHash } from '../../app/router.ts';
import { readDocsSortKey, writeDocsSortKey } from '../../domain/docs/prefs.ts';
import { searchTree, visibleKbs, type DocsSortKey } from '../../domain/docs/kbView.ts';
import { ancestorsOf } from '../../domain/docs/tree.ts';
import type { DocsActions } from '../../hooks/useDocsActions.ts';
import type { DocsTreeUiState } from '../../hooks/useDocsTree.ts';
import { IconArrowLeft, IconChevron, IconSort } from '../Icon.tsx';
import { IconPlus } from '../IconDocs.tsx';
import { DocsKbDialog, type KbInfoInput } from './DocsKbDialog.tsx';
import { DocsMenu, type DocsMenuItem } from './DocsMenu.tsx';
import { DocsTree } from './DocsTree.tsx';

interface Props {
  store: DocsStore;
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

const SORT_LABEL: Record<DocsSortKey, string> = {
  manual: DOCS_COPY.docsSortManual,
  title: DOCS_COPY.docsSortTitle,
  updated: DOCS_COPY.docsSortUpdated,
  created: DOCS_COPY.docsSortCreated,
};

export function DocsRail({ store, kbs, docs, kb, view, currentDocId, treeState, actions, onNavigate, onOpenMove }: Props) {
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<DocsSortKey>(() => readDocsSortKey(store, kb.id));
  const [dialog, setDialog] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const restored = useRef(false);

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

  // 恢复树滚动位置（每库一次）
  useEffect(() => {
    if (restored.current || !scrollRef.current) return;
    restored.current = true;
    scrollRef.current.scrollTop = treeState.scrollTop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const kbItems: DocsMenuItem[] = [
    ...visible.map((k) => ({
      key: k.id,
      label: `${k.icon ? `${k.icon} ` : ''}${k.title}`,
      radio: true,
      checked: k.id === kb.id,
      onSelect: () => onNavigate(docsKbHash(k.id)),
    })),
    { key: '__new', label: DOCS_COPY.docsNewKb, icon: <IconPlus size={14} />, onSelect: () => setDialog(true) },
  ];

  const sortItems: DocsMenuItem[] = (Object.keys(SORT_LABEL) as DocsSortKey[]).map((key) => ({
    key,
    label: SORT_LABEL[key],
    radio: true,
    checked: key === sortKey,
    onSelect: () => {
      setSortKey(key);
      writeDocsSortKey(store, kb.id, key);
    },
  }));

  const submitKb = (input: KbInfoInput) => {
    const created = actions.createKbWithInfo(input);
    setDialog(false);
    onNavigate(docsKbHash(created.id));
  };

  const createRootDoc = () => {
    try {
      const doc = actions.createDocIn(kb.id, null);
      onNavigate(docsDocHash(kb.id, doc.id));
    } catch {
      /* 知识库已被删除时由外层状态兜底 */
    }
  };

  const docCount = docs.filter((d) => d.kbId === kb.id && d.deletedAt === null).length;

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
          width={240}
          className="docs-kb-switcher"
          triggerClassName="docs-kb-switcher-btn"
          trigger={
            <>
              <span aria-hidden="true">{kb.icon ?? '📘'}</span>
              <span className="docs-kb-switcher-name">{kb.title}</span>
              <IconChevron size={12} />
            </>
          }
        />
      </div>

      <label className="docs-rail-search">
        <span className="sr-only">{DOCS_COPY.docsKbSearchLabel}</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={DOCS_COPY.docsKbSearchPlaceholder}
          aria-label={DOCS_COPY.docsKbSearchLabel}
          className="field docs-filter-input"
        />
        {query.length > 0 ? (
          <button type="button" className="docs-filter-clear" onClick={() => setQuery('')}>
            {DOCS_COPY.docsKbSearchClear}
          </button>
        ) : null}
      </label>

      <button type="button" className="btn btn-primary btn-sm docs-rail-new" onClick={createRootDoc}>
        <IconPlus size={14} />
        {DOCS_COPY.docsNewDoc}
      </button>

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
          <span aria-hidden="true">🏠</span>
          {DOCS_COPY.docsKbNavHome}
        </a>
        <a
          href={docsKbHash(kb.id, 'toc')}
          className={`docs-rail-nav-item${view === 'toc' ? ' is-active' : ''}`}
          aria-current={view === 'toc' ? 'page' : undefined}
          onClick={(e) => {
            e.preventDefault();
            onNavigate(docsKbHash(kb.id, 'toc'));
          }}
        >
          <span aria-hidden="true">📑</span>
          {DOCS_COPY.docsKbNavToc}
          <span className="docs-rail-count">{docCount}</span>
        </a>
      </nav>

      <div className="docs-tree-head">
        <span className="docs-tree-head-title">{DOCS_COPY.docsTreeLabel}</span>
        <DocsMenu
          items={sortItems}
          label={DOCS_COPY.docsSortMenuLabel}
          menuLabel={DOCS_COPY.docsSortMenuLabel}
          trigger={<IconSort size={15} />}
          width={168}
        />
      </div>

      <div
        ref={scrollRef}
        className="docs-tree-scroll"
        onScroll={(e) => treeState.setScrollTop(Math.round(e.currentTarget.scrollTop))}
      >
        {search && search.visible.size === 0 ? (
          <div className="docs-tree-empty" role="status">
            <p className="docs-tree-empty-title">{DOCS_COPY.docsKbSearchEmpty}</p>
          </div>
        ) : (
          <DocsTree
            key={kb.id}
            kbId={kb.id}
            docs={docs}
            sortKey={sortKey}
            currentDocId={currentDocId}
            visibleIds={visibleIds}
            treeState={treeState}
            actions={actions}
            onNavigate={onNavigate}
            onOpenMove={onOpenMove}
          />
        )}
      </div>

      {dialog ? <DocsKbDialog mode="create" onClose={() => setDialog(false)} onSubmit={submitKb} /> : null}
    </div>
  );
}