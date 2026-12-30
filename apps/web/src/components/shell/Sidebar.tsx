import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { COPY, conflictGroupLabel, tagCountLabel } from '../../design/copy.ts';
import type { TagMenuAction, TopicMutationResult } from '../../types.ts';
import type { SavedSearch, TopicWithCount } from '../../domain/search/savedSearches.ts';
import type { TagNode } from '../../domain/notes/view.ts';
import type { NoteCategory } from '../../domain/notes/categoryFilter.ts';
import { countTagTree, filterTagTree, firstMatchedTag } from '../../domain/tags/tagFilter.ts';
import { loadAllGroupOpen, saveAllGroupOpen } from '../../domain/tags/tagTreeState.ts';
import type { HeatCell } from '../../domain/notes/heat.ts';
import { pinnedTagList } from '../../domain/notes/view.ts';
import { CategoryNav } from './CategoryNav.tsx';
import { SideNav } from './SideNav.tsx';
import { SidebarTagSearch } from './SidebarTagSearch.tsx';
import { TagAllBar } from '../tags/TagAllBar.tsx';
import { TagPinned } from '../tags/TagPinned.tsx';
import { TagTree } from '../tags/TagTree.tsx';

// 标签排序弹窗按需加载：只在点击排序时下载，不占首屏包
const TagSortDialog = lazy(() => import('../tags/TagSortDialog.tsx').then((m) => ({ default: m.TagSortDialog })));
import type { TopicMenuAction } from './TopicMenu.tsx';
import { TopicRenameDialog } from './TopicRenameDialog.tsx';
import { IconChevron, IconClose, IconCopy, IconList, IconSliders, IconSync } from '../icons/Icon.tsx';
import type { NavKey } from '../../app/router.ts';
import { MiniHeatmap, Stat } from './SidebarHeat.tsx';
import { SidebarTopics } from './SidebarTopics.tsx';
import { SyncStatusButton } from './SyncStatusButton.tsx';
export type { NavKey } from '../../app/router.ts';

interface Props {
  nav: NavKey;
  activeTag: string | null;
  activeTopicId: string | null;
  topics: TopicWithCount[];
  conflictCount: number;
  stats: { total: number; chars: number; days: number };
  tagTree: TagNode[];
  heat: HeatCell[];
  /** 当前按日筛选的日期（YYYY-MM-DD）；null 表示未筛选 */
  activeDate: string | null;
  /** 当前分类筛选（全部笔记下）；null 表示未筛选 */
  activeCategory: NoteCategory | null;
  /** 各分类下的笔记数（侧栏分类子项展示） */
  categoryCounts: Record<NoteCategory, number>;
  open: boolean;
  /** 设置弹窗打开时让侧栏退出焦点与可点区域 */
  inert?: boolean;
  syncing: boolean;
  syncDisabled: boolean;
  syncHint: string;
  /** 同步状态文案（仅本机 / 离线 · N 条待同步 / 同步中… / 已同步）：显示在品牌名后 */
  statusText: string;
  /** 同步出错时状态点用警示色 */
  statusError: boolean;
  /** 桌面端应用内更新入口（与状态 / 同步 / 设置同一组图标） */
  updateEntry?: ReactNode;
  onNavigate: (route: string) => void;
  onSync: () => void;
  onClose: () => void;
  onSelectDate: (date: string | null) => void;
  onTagAction: (key: string, action: TagMenuAction) => void;
  /** 保存标签自定义排序；null 表示恢复默认（清除自定义顺序） */
  onSortSave: (order: Record<string, number> | null) => void;
  onTopicRename: (id: string, name: string) => TopicMutationResult;
  onTopicDelete: (id: string) => void;
}

export function Sidebar({
  nav,
  activeTag,
  activeTopicId,
  topics,
  conflictCount,
  stats,
  tagTree,
  heat,
  activeDate,
  activeCategory,
  categoryCounts,
  open,
  inert = false,
  syncing,
  syncDisabled,
  syncHint,
  statusText,
  statusError,
  updateEntry,
  onNavigate,
  onSync,
  onClose,
  onSelectDate,
  onTagAction,
  onSortSave,
  onTopicRename,
  onTopicDelete,
}: Props) {
  const [renaming, setRenaming] = useState<SavedSearch | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [sortOpen, setSortOpen] = useState(false);
  const [catOpen, setCatOpen] = useState(true);
  const [allOpen, setAllOpen] = useState(() => loadAllGroupOpen());
  const searchRef = useRef<HTMLInputElement>(null);
  // 窄屏抽屉关闭时移出焦点顺序（桌面端侧栏常驻，不能 inert）
  const [narrow, setNarrow] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches,
  );
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = () => setNarrow(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  useEffect(() => {
    if (activeCategory !== null) setCatOpen(true);
  }, [activeCategory]);
  useEffect(() => {
    if (!searchOpen) return;
    searchRef.current?.scrollIntoView({ block: 'center' });
    searchRef.current?.focus({ preventScroll: true });
  }, [searchOpen]);
  const tagTotal = useMemo(() => countTagTree(tagTree), [tagTree]);
  const pinnedList = useMemo(() => pinnedTagList(tagTree), [tagTree]);
  const filter = useMemo(() => filterTagTree(tagTree, query), [tagTree, query]);
  // 标签列表实际渲染条件（供 aria-controls 与列表渲染共用，避免指向不存在的节点）
  const tagListShown = tagTree.length > 0 && (allOpen || !!filter) && !(filter && filter.count === 0);
  const closeSearch = useCallback(() => {
    setSearchOpen(false);
    setQuery('');
  }, []);
  const closeSort = useCallback(() => setSortOpen(false), []);
  const toggleAll = useCallback(() => {
    const next = !allOpen;
    saveAllGroupOpen(next);
    setAllOpen(next);
    // 折叠时一并收起搜索，避免过滤结果让标签树看起来“收不起来”
    if (!next) closeSearch();
  }, [allOpen, closeSearch]);
  const toggleSearch = useCallback(() => {
    if (searchOpen) {
      setSearchOpen(false);
      setQuery('');
      return;
    }
    // 打开搜索时确保标签树展开，避免输入了关键词却看不到结果
    setAllOpen((prev) => {
      if (prev) return prev;
      saveAllGroupOpen(true);
      return true;
    });
    setSearchOpen(true);
  }, [searchOpen]);
  const go = useCallback(
    (route: string) => {
      onNavigate(route);
      onClose();
      closeSearch();
    },
    [onNavigate, onClose, closeSearch],
  );
  const onSelectTag = useCallback((key: string) => go(`#/tags/${encodeURIComponent(key)}`), [go]);
  const onSearchKey = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (query) setQuery('');
      else closeSearch();
    } else if (e.key === 'Enter' && filter && filter.count > 0) {
      const first = firstMatchedTag(filter);
      if (first) go(`#/tags/${encodeURIComponent(first)}`);
    }
  };
  const onTopicAction = (id: string, action: TopicMenuAction) => {
    if (action === 'delete') {
      onTopicDelete(id);
      return;
    }
    const topic = topics.find((t) => t.id === id);
    if (topic) setRenaming(topic);
  };
  return (
    <>
      {open && (
        <div className="scrim-in fixed inset-0 z-30 bg-[var(--scrim)] md:hidden" onClick={onClose} aria-hidden="true" />
      )}
      <aside
        className={`sidebar fixed inset-y-0 left-0 z-40 flex shrink-0 flex-col overflow-hidden px-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] md:sticky md:top-0 md:z-auto md:h-screen md:translate-x-0 md:self-start ${
          open ? 'translate-x-0 shadow-[var(--shadow-overlay)]' : '-translate-x-full md:translate-x-0'
        }`}
        aria-label={COPY.sidebarLabel}
        inert={inert || (narrow && !open) || undefined}
      >
        <div className="side-scroll flex min-h-0 flex-1 flex-col">
          <div className="flex items-center gap-2 px-1.5">
            <button type="button" onClick={() => go('#/')} className="brand-word shrink-0" aria-label={COPY.appName}>
              {COPY.appName}
              <span className="brand-dot">.</span>
            </button>
            <div className="ml-auto flex shrink-0 items-center gap-0.5">
              {updateEntry}
              <SyncStatusButton
                statusText={statusText}
                statusError={statusError}
                syncing={syncing}
                onOpenSyncSettings={() => go('#/settings/sync')}
              />
              <span className="side-tip-host">
                <button
                  type="button"
                  onClick={onSync}
                  disabled={syncDisabled}
                  aria-label={COPY.syncNow}
                  className="icon-btn sidebar-icon disabled:cursor-default disabled:opacity-45"
                >
                  <IconSync className={syncing ? 'animate-spin motion-reduce:animate-none' : undefined} />
                </button>
                <span className="side-tip" aria-hidden="true">
                  {syncHint}
                </span>
              </span>
              <button
                type="button"
                onClick={() => go('#/settings')}
                aria-label={COPY.navSettings}
                data-settings-trigger
                data-view-prefetch="settings"
                aria-current={nav === 'settings' ? 'page' : undefined}
                className={`icon-btn sidebar-icon side-tip-host ${nav === 'settings' ? 'is-active' : ''}`}
              >
                <IconSliders />
                <span className="side-tip" aria-hidden="true">
                  {COPY.navSettings}
                </span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label={COPY.close}
                title={COPY.close}
                className="icon-btn sidebar-icon md:hidden"
              >
                <IconClose size={16} />
              </button>
            </div>
          </div>

          <div className="side-rule" aria-hidden="true" />

          <button
            type="button"
            onClick={() => go('#/stats')}
            data-view-prefetch="stats"
            title={COPY.navStats}
            className="side-stats -mx-1.5 mt-2"
          >
            <Stat value={String(stats.total)} label={COPY.statCards} />
            <Stat value={String(tagTotal)} label={COPY.tagsTitle} title={tagCountLabel(tagTotal)} />
            <Stat value={String(stats.days)} label={COPY.statDays} />
            <span className="sr-only">{COPY.navStats}</span>
          </button>

          <div className="mt-3 px-1.5">
            <MiniHeatmap
              cells={heat}
              activeDate={activeDate}
              onSelect={(date) => {
                onSelectDate(date === activeDate ? null : date);
                onClose();
              }}
            />
          </div>

          <SideNav
            nav={nav}
            onGo={go}
            record={
              <>
                <button
                  type="button"
                  onClick={() => {
                    // 整行可点：切换分类子项的展开/收起，同时回到全部笔记
                    setCatOpen((v) => !v);
                    go('#/');
                  }}
                  aria-current={nav === 'all' ? 'page' : undefined}
                  aria-expanded={catOpen}
                  aria-controls="nav-category-list"
                  title={catOpen ? COPY.categoryCollapse : COPY.categoryExpand}
                  className={`nav-item min-w-0 flex-1 ${nav === 'all' ? 'is-active' : ''}`}
                >
                  <IconList className="nav-icon" />
                  <span className="min-w-0 flex-1 truncate text-left">{COPY.navAll}</span>
                  <IconChevron
                    size={13}
                    className={`nav-icon transition-transform duration-200 ${catOpen ? 'rotate-90' : ''}`}
                  />
                </button>
                {catOpen && (
                  <>
                    <CategoryNav counts={categoryCounts} activeCategory={activeCategory} onSelect={go} />
                    <div className="side-rule my-2" aria-hidden="true" />
                  </>
                )}

                <div className="mt-3 px-1.5">
                  {/* 置顶标签单独一块：没有置顶或正在搜索时不显示 */}
                  {!filter && (
                    <TagPinned
                      nodes={pinnedList}
                      activeTag={activeTag}
                      onSelect={onSelectTag}
                      onTagAction={onTagAction}
                    />
                  )}
                  <TagAllBar
                    total={tagTotal}
                    open={allOpen || !!filter}
                    onToggle={toggleAll}
                    searchOpen={searchOpen}
                    onToggleSearch={toggleSearch}
                    onOpenSort={() => setSortOpen(true)}
                    controls={tagListShown ? 'tag-all-list' : undefined}
                  />
                  {searchOpen && tagTree.length > 0 && (
                    <SidebarTagSearch
                      inputRef={searchRef}
                      query={query}
                      matchCount={filter ? filter.count : null}
                      onChange={setQuery}
                      onKeyDown={onSearchKey}
                    />
                  )}
                  {tagTree.length === 0 ? (
                    <p className="mt-2 text-[12.5px] leading-relaxed text-[var(--ink-muted-strong)]">
                      {COPY.sideTagsHint}
                    </p>
                  ) : tagListShown ? (
                    <div id="tag-all-list" className="mt-2">
                      <TagTree
                        nodes={filter ? filter.nodes : tagTree}
                        activeTag={activeTag}
                        query={filter ? query : undefined}
                        matched={filter?.matched}
                        onSelect={onSelectTag}
                        onTagAction={onTagAction}
                      />
                    </div>
                  ) : null}
                </div>

                <SidebarTopics
                  topics={topics}
                  activeTopicId={activeTopicId}
                  nav={nav}
                  onGo={go}
                  onTopicAction={onTopicAction}
                />
              </>
            }
          />
        </div>

        {conflictCount > 0 && (
          <div className="mt-4 flex flex-col gap-0.5 border-t border-[var(--line-hair)] px-0.5 pt-4">
            <button
              type="button"
              onClick={() => go('#/conflicts')}
              data-view-prefetch="conflicts"
              aria-current={nav === 'conflicts' ? 'page' : undefined}
              className={`nav-item text-[13px] ${nav === 'conflicts' ? 'is-active' : ''}`}
            >
              <IconCopy className="nav-icon" size={15} />
              {COPY.navConflicts}
              <span className="nav-count tabular" title={conflictGroupLabel(conflictCount)}>
                {conflictCount}
              </span>
            </button>
          </div>
        )}
      </aside>
      {sortOpen && (
        <Suspense fallback={null}>
          <TagSortDialog nodes={tagTree} onClose={closeSort} onSave={onSortSave} />
        </Suspense>
      )}
      {renaming && (
        <TopicRenameDialog
          key={renaming.id}
          topic={renaming}
          onClose={() => setRenaming(null)}
          onSubmit={(id, name) => {
            const res = onTopicRename(id, name);
            if (res.ok) setRenaming(null);
            return res;
          }}
        />
      )}
    </>
  );
}
