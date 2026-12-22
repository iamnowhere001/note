import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { COPY, categoryLabel, conflictGroupLabel, heatCellAria, heatCellTip, sideHeatSummary, tagCountLabel, tagSearchCount } from '../design/copy.ts';
import type { TagMenuAction, TopicMutationResult } from '../types.ts';
import type { SavedSearch, TopicWithCount } from '../domain/search/savedSearches.ts';
import type { TagNode } from '../domain/notes/view.ts';
import type { NoteCategory } from '../domain/notes/categoryFilter.ts';
import { categoryHash } from '../app/router.ts';
import { countTagTree, filterTagTree, firstMatchedTag } from '../domain/tags/tagFilter.ts';
import { heatWeeks, type HeatCell } from '../domain/notes/heat.ts';
import { sideCharStat } from '../domain/notes/view.ts';
import { TagSortDialog } from './TagSortDialog.tsx';
import { TagTree } from './TagTree.tsx';
import { TopicMenu, type TopicMenuAction } from './TopicMenu.tsx';
import { TopicRenameDialog } from './TopicRenameDialog.tsx';
import { IconBook, IconCalendar, IconChart, IconChevron, IconClose, IconCopy, IconImage, IconLearn, IconLink, IconList, IconSearch, IconShuffle, IconSliders, IconSync, IconTag, IconTrash } from './Icon.tsx';

export type NavKey = 'all' | 'review' | 'weekly' | 'conflicts' | 'random' | 'learn' | 'stats' | 'trash' | 'settings' | 'tag' | 'topic' | 'capsules' | 'onthisday';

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
  open: boolean;
  /** 设置弹窗打开时让侧栏退出焦点与可点区域 */
  inert?: boolean;
  syncing: boolean;
  syncDisabled: boolean;
  syncHint: string;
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

const NAV_ITEMS: Array<{ key: NavKey; route: string; label: string; icon: typeof IconList }> = [
  { key: 'review', route: '#/review', label: COPY.navReview, icon: IconBook },
  { key: 'weekly', route: '#/weekly', label: COPY.navWeekly, icon: IconCalendar },
  { key: 'random', route: '#/random', label: COPY.navRandom, icon: IconShuffle },
  { key: 'learn', route: '#/learn', label: COPY.navLearn, icon: IconLearn },
  { key: 'stats', route: '#/stats', label: COPY.navStats, icon: IconChart },
];

const CATEGORY_KEYS: readonly NoteCategory[] = ['untagged', 'has-image', 'has-link'];

function categoryIcon(category: NoteCategory): typeof IconTag {
  if (category === 'has-image') return IconImage;
  if (category === 'has-link') return IconLink;
  return IconTag;
}

const HEAT_WEEKS = 12;
/** 有记录档位相对 --accent 的混色比例（0 档由 .heat-cell 默认底色承担） */
const HEAT_MIX = [0, 34, 54, 76, 100] as const;

function MiniHeatmap({
  cells,
  activeDate,
  onSelect,
}: {
  cells: HeatCell[];
  activeDate: string | null;
  onSelect: (date: string) => void;
}) {
  const weeks = useMemo(() => heatWeeks(cells, HEAT_WEEKS), [cells]);
  const today = cells[cells.length - 1]?.date ?? '';
  const activeDays = weeks.reduce((n, w) => n + w.days.filter((c) => c && c.count > 0).length, 0);
  const dates = useMemo(
    () => weeks.flatMap((w) => w.days.filter((c): c is HeatCell => c !== null).map((c) => c.date)),
    [weeks],
  );
  const selected = activeDate !== null && dates.includes(activeDate) ? activeDate : null;
  const [roving, setRoving] = useState(today);
  const [tip, setTip] = useState<{ text: string; x: number; y: number; below: boolean } | null>(null);
  const cellRefs = useRef(new Map<string, HTMLButtonElement>());
  useEffect(() => {
    if (selected !== null) setRoving(selected);
  }, [selected]);
  useEffect(() => {
    if (tip === null) return;
    const hide = () => setTip(null);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, [tip !== null]);
  const tabStop = dates.includes(roving) ? roving : (selected ?? (dates.includes(today) ? today : (dates[dates.length - 1] ?? '')));
  const showTip = (el: HTMLElement, text: string, row: number) => {
    const r = el.getBoundingClientRect();
    const half = 84;
    const x = Math.min(Math.max(r.left + r.width / 2, half + 8), window.innerWidth - half - 8);
    // 顶部两行放在格子下方，避免盖住「记录节奏」小标题
    const below = row <= 1;
    setTip({ text, x, y: below ? r.bottom + 8 : r.top - 8, below });
  };
  const onCellKey = (e: ReactKeyboardEvent<HTMLButtonElement>, date: string) => {
    const delta = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' ? -7 : e.key === 'ArrowRight' ? 7 : 0;
    if (delta === 0) return;
    const next = dates[dates.indexOf(date) + delta];
    if (!next) return;
    e.preventDefault();
    setRoving(next);
    setTip(null);
    cellRefs.current.get(next)?.focus();
  };
  return (
    <div role="group" aria-label={sideHeatSummary(activeDays)}>
      <div className="side-heat-head" aria-hidden="true">
        <span>{COPY.sideHeatTitle}</span>
        <span className="side-heat-hint">{COPY.sideHeatHint}</span>
      </div>
      <div className={`side-heat${selected !== null ? ' has-selected' : ''}`}>
        {weeks.flatMap((w, wi) =>
          w.days.map((c, di) =>
            c ? (
              <button
                key={c.date}
                ref={(el) => {
                  if (el) cellRefs.current.set(c.date, el);
                  else cellRefs.current.delete(c.date);
                }}
                type="button"
                aria-label={heatCellAria(c.date, c.count, c.date === selected)}
                aria-pressed={c.date === selected}
                tabIndex={c.date === tabStop ? 0 : -1}
                className={`heat-cell${c.date === today ? ' is-today' : ''}${c.date === selected ? ' is-selected' : ''}`}
                style={
                  c.level > 0
                    ? { background: `color-mix(in srgb, var(--accent) ${HEAT_MIX[c.level]}%, transparent)` }
                    : undefined
                }
                onClick={() => {
                  setTip(null);
                  onSelect(c.date);
                }}
                onKeyDown={(e) => onCellKey(e, c.date)}
                onMouseEnter={(e) => showTip(e.currentTarget, heatCellTip(c.date, c.count, c.date === selected), di)}
                onMouseLeave={() => setTip(null)}
                onFocus={(e) => {
                  if (e.currentTarget.matches(':focus-visible')) {
                    showTip(e.currentTarget, heatCellTip(c.date, c.count, c.date === selected), di);
                  }
                }}
                onBlur={() => setTip(null)}
              />
            ) : (
              <span key={`${wi}-${di}`} className="heat-cell invisible" aria-hidden="true" />
            ),
          ),
        )}
      </div>
      <div className="tabular mt-2 grid grid-cols-12 gap-[3px]" aria-hidden="true">
        {weeks.map((w, i) => (
          <span key={i} className="whitespace-nowrap text-[10px] leading-none tracking-[0.02em] text-[var(--ink-muted-strong)]">
            {w.monthLabel ?? ''}
          </span>
        ))}
      </div>
      {tip &&
        createPortal(
          <div
            className="heat-tip"
            role="tooltip"
            aria-hidden="true"
            style={{ left: tip.x, top: tip.y, transform: tip.below ? 'translate(-50%, 0)' : undefined }}
          >
            {tip.text}
          </div>,
          document.body,
        )}
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="tabular font-display text-[30px] leading-none font-semibold tracking-[-0.01em] text-[var(--ink)]">{value}</span>
      <span className="text-[10px] tracking-[0.16em] text-[var(--ink-muted-strong)]">{label}</span>
    </div>
  );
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
  open,
  inert = false,
  syncing,
  syncDisabled,
  syncHint,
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
  const searchRef = useRef<HTMLInputElement>(null);
  // 窄屏抽屉关闭时移出焦点顺序（桌面端侧栏常驻，不能 inert）
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches);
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
  const chars = sideCharStat(stats.chars);
  const tagTotal = useMemo(() => countTagTree(tagTree), [tagTree]);
  const filter = useMemo(() => filterTagTree(tagTree, query), [tagTree, query]);
  const closeSearch = useCallback(() => {
    setSearchOpen(false);
    setQuery('');
  }, []);
  const closeSort = useCallback(() => setSortOpen(false), []);
  const go = useCallback(
    (route: string) => {
      onNavigate(route);
      onClose();
      closeSearch();
    },
    [onNavigate, onClose, closeSearch],
  );
  const onSelectTag = useCallback(
    (key: string) => go(`#/tags/${encodeURIComponent(key)}`),
    [go],
  );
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
      {open && <div className="fixed inset-0 z-30 bg-[var(--scrim)] md:hidden" onClick={onClose} aria-hidden="true" />}
      <aside
        className={`sidebar fixed inset-y-0 left-0 z-40 flex w-[268px] shrink-0 flex-col overflow-hidden px-4 pt-5 pb-6 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] md:sticky md:top-0 md:z-auto md:h-screen md:w-[252px] md:translate-x-0 md:self-start ${
          open ? 'translate-x-0 shadow-[var(--shadow-overlay)]' : '-translate-x-full md:translate-x-0'
        }`}
        aria-label={COPY.sidebarLabel}
        inert={inert || (narrow && !open) || undefined}
      >
        <div className="side-scroll flex min-h-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-2 px-1.5">
          <button type="button" onClick={() => go('#/')} className="brand-word" aria-label={COPY.appName}>
            {COPY.appName}
            <span className="brand-dot">.</span>
          </button>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={onSync}
              disabled={syncDisabled}
              title={syncHint}
              aria-label={COPY.syncNow}
              className="icon-btn sidebar-icon disabled:cursor-default disabled:opacity-45"
            >
              <IconSync className={syncing ? 'animate-spin motion-reduce:animate-none' : undefined} />
            </button>
            <button
              type="button"
              onClick={() => go('#/settings')}
              aria-label={COPY.navSettings}
              data-settings-trigger
              aria-current={nav === 'settings' ? 'page' : undefined}
              className={`icon-btn sidebar-icon ${nav === 'settings' ? 'is-active' : ''}`}
            >
              <IconSliders />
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

        <div className="mt-5 grid grid-cols-3 gap-3 px-1.5">
          <Stat value={String(stats.total)} label={COPY.statCards} />
          <Stat
            value={chars.value}
            label={chars.unit === 'wan' ? COPY.statCharsWan : COPY.statChars}
          />
          <Stat value={String(stats.days)} label={COPY.statDays} />
        </div>

        <div className="mt-6 px-1.5">
          <MiniHeatmap
            cells={heat}
            activeDate={activeDate}
            onSelect={(date) => {
              onSelectDate(date === activeDate ? null : date);
              onClose();
            }}
          />
        </div>

        <nav className="mt-6 flex flex-col gap-0.5" aria-label={COPY.navMainLabel}>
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
              <ul id="nav-category-list" className="nav-children">
                {CATEGORY_KEYS.map((key) => {
                  const active = activeCategory === key;
                  const Icon = categoryIcon(key);
                  return (
                    <li key={key} className="tag-node">
                      <div className={`tag-row${active ? ' is-active' : ''}`}>
                        <button
                          type="button"
                          onClick={() => go(categoryHash(key))}
                          aria-current={active ? 'page' : undefined}
                          className="tag-item"
                        >
                          <span className="tag-item-label">
                            <span className="tag-lead">
                              <Icon size={13} />
                            </span>
                            <span className="tag-name">{categoryLabel(key)}</span>
                          </span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <div className="side-rule my-2" aria-hidden="true" />
            </>
          )}
          {NAV_ITEMS.map((item) => {
            const active = nav === item.key;
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => go(item.route)}
                aria-current={active ? 'page' : undefined}
                className={`nav-item ${active ? 'is-active' : ''}`}
              >
                <Icon className="nav-icon" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="mt-6 px-1.5">
          <div className="side-head">
            <div className="side-label side-label-tags !px-0">
              {COPY.tagsTitle}
              {tagTotal > 0 && (
                <span className="side-count tabular" title={tagCountLabel(tagTotal)}>
                  {tagTotal}
                </span>
              )}
            </div>
            {tagTotal > 0 && (
              <div className="side-tools">
                <button
                  type="button"
                  className={`side-tool${searchOpen ? ' is-active' : ''}`}
                  aria-label={COPY.tagSearch}
                  aria-expanded={searchOpen}
                  title={COPY.tagSearch}
                  onClick={() => {
                    if (searchOpen) closeSearch();
                    else setSearchOpen(true);
                  }}
                >
                  <IconSearch size={13} />
                </button>
                <button
                  type="button"
                  className="side-tool side-tool-text"
                  aria-label={COPY.tagSortTitle}
                  title={COPY.tagSortTitle}
                  disabled={tagTotal < 2}
                  onClick={() => setSortOpen(true)}
                >
                  {COPY.tagSort}
                </button>
              </div>
            )}
          </div>
          {searchOpen && tagTree.length > 0 && (
            <>
              <div className="tag-search">
                <IconSearch size={13} className="tag-search-icon" />
                <input
                  ref={searchRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={onSearchKey}
                  placeholder={COPY.tagSearchPlaceholder}
                  aria-label={COPY.tagSearch}
                  enterKeyHint="search"
                  className="tag-search-input"
                />
                {query && (
                  <button
                    type="button"
                    className="tag-search-clear"
                    aria-label={COPY.tagSearchClear}
                    onClick={() => {
                      setQuery('');
                      searchRef.current?.focus();
                    }}
                  >
                    <IconClose size={11} />
                  </button>
                )}
              </div>
              {filter && (
                <p className="tag-search-meta" role="status">
                  {filter.count > 0 ? tagSearchCount(filter.count) : COPY.tagSearchEmpty}
                </p>
              )}
            </>
          )}
          {tagTree.length === 0 ? (
            <p className="mt-2 text-[12.5px] leading-relaxed text-[var(--ink-muted-strong)]">
              {COPY.sideTagsHint}
            </p>
          ) : filter && filter.count === 0 ? null : (
            <div className="mt-2">
              <TagTree
                nodes={filter ? filter.nodes : tagTree}
                activeTag={activeTag}
                query={filter ? query : undefined}
                matched={filter?.matched}
                onSelect={onSelectTag}
                onTagAction={onTagAction}
              />
            </div>
          )}
        </div>

        {topics.length > 0 && (
          <div className="mt-6 px-1.5">
            <div className="side-label !px-0">{COPY.topicsTitle}</div>
            <ul className="tag-list mt-2">
              {topics.map((t) => {
                const active = activeTopicId === t.id;
                return (
                  <li key={t.id} className="tag-node">
                    <div className={`tag-row${active ? ' is-active' : ''}`}>
                      <button
                        type="button"
                        onClick={() => go(`#/topic/${encodeURIComponent(t.id)}`)}
                        title={t.query}
                        aria-current={active ? 'page' : undefined}
                        className="tag-item"
                      >
                        <span className="tag-item-label">
                          <span className="tag-lead">
                            <span className="topic-glyph" aria-hidden="true">
                              <IconBook size={13} />
                            </span>
                          </span>
                          <span className="tag-name">{t.name}</span>
                        </span>
                        <span className="tag-row-meta">
                          <span className="tag-count tabular">{t.count}</span>
                        </span>
                      </button>
                      <TopicMenu topic={t} onAction={onTopicAction} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        </div>

        <div className="mt-4 flex flex-col gap-0.5 border-t border-[var(--line-hair)] px-0.5 pt-4">
          {conflictCount > 0 && (
            <button
              type="button"
              onClick={() => go('#/conflicts')}
              aria-current={nav === 'conflicts' ? 'page' : undefined}
              className={`nav-item text-[13px] ${nav === 'conflicts' ? 'is-active' : ''}`}
            >
              <IconCopy className="nav-icon" size={15} />
              {COPY.navConflicts}
              <span className="nav-count tabular" title={conflictGroupLabel(conflictCount)}>
                {conflictCount}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => go('#/trash')}
            aria-current={nav === 'trash' ? 'page' : undefined}
            className={`nav-item text-[13px] ${nav === 'trash' ? 'is-active' : ''}`}
          >
            <IconTrash className="nav-icon" size={15} />
            {COPY.navTrash}
          </button>
        </div>
      </aside>
      {sortOpen && <TagSortDialog nodes={tagTree} onClose={closeSort} onSave={onSortSave} />}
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