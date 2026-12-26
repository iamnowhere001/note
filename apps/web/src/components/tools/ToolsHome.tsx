/** 思维工具首页（M97-01，对齐知识库总览；M108-01 原地展开 + 目录检索）：
 *  画布页头 + 书签式续读 + 卷首/尾声紧凑条 + 「全部板块 9」搜索/视图切换 +
 *  三列板块卡片（网格按当前列数分行，面板紧随被点卡片所在行、整行铺开；列表与窄屏在卡片内原地展开）。 */
import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { COPY } from '../../design/copy.ts';
import type { LearnProgress } from '../../domain/learn/progress.ts';
import {
  readToolsCollapsed,
  readToolsViewMode,
  writeToolsCollapsed,
  writeToolsViewMode,
  type ToolsViewMode,
} from '../../domain/tools/prefs.ts';
import { searchTools } from '../../domain/tools/search.ts';
import { sectionAtlasOf, sectionAtlasHash } from '../../domain/tools/sectionAtlas.ts';
import { nextToolToRead, toolReadCount, toolTotals } from '../../domain/tools/tools.ts';
import type { ToolsCatalog, ToolSection } from '../../domain/tools/types.ts';
import { IconGridView, IconListView } from '../icons/IconDocs.tsx';
import { DeepSubcategory, FoundationSubcategory, NineSubcategory, SubcatToggle, ToolRow } from './ToolsSubcats.tsx';
import { ToolsBookends, ToolsContinueBar, ToolsHomeHeader } from './ToolsHomeIntro.tsx';
import { ToolsSearchBox, ToolsSearchResults } from './ToolsSearch.tsx';
import { ToolsSectionCard, ToolsSectionPanel } from './ToolsSectionCard.tsx';

interface Props {
  catalog: ToolsCatalog;
  progress: LearnProgress;
  onOpenTool: (id: string) => void;
  onOpenLesson: (id: string) => void;
  onOpenNineMap: () => void;
  onOpenFoundation: (focus?: string) => void;
  onOpenAtlas: (sectionId: string, focus?: string) => void;
  onRandom: () => void;
  /** 从阅读页返回首页时恢复上次滚动位置（M108-01） */
  restoreScroll?: number | null;
  onScrollRestored?: () => void;
}

interface Layout {
  narrow: boolean;
  twoCol: boolean;
}

const NARROW_QUERY = '(max-width: 40em)';
const TWO_COL_QUERY = '(max-width: 60em)';

function readLayout(): Layout {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return { narrow: false, twoCol: false };
  }
  return {
    narrow: window.matchMedia(NARROW_QUERY).matches,
    twoCol: window.matchMedia(TWO_COL_QUERY).matches,
  };
}

export function ToolsHome({
  catalog,
  progress,
  onOpenTool,
  onOpenLesson,
  onOpenNineMap,
  onOpenFoundation,
  onOpenAtlas,
  onRandom,
  restoreScroll,
  onScrollRestored,
}: Props) {
  const totals = toolTotals(catalog);
  const readCount = toolReadCount(catalog, progress.read);
  const allRead = totals.tools > 0 && readCount >= totals.tools;
  const next = nextToolToRead(catalog, progress.read);
  const [layout, setLayout] = useState<Layout>(() => readLayout());
  const [viewMode, setViewMode] = useState<ToolsViewMode>(() => readToolsViewMode());
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    const collapsed = readToolsCollapsed();
    if (!collapsed) return new Set();
    const closed = new Set(collapsed);
    return new Set(catalog.sections.filter((section) => !closed.has(section.id)).map((section) => section.id));
  });
  const [query, setQuery] = useState('');
  const [nineOpen, setNineOpen] = useState(true);
  const [foundationOpen, setFoundationOpen] = useState(true);
  const [deepOpen, setDeepOpen] = useState<Set<string>>(() => new Set());
  const cardRefs = useRef(new Map<string, HTMLButtonElement>());
  const scrollTargetRef = useRef<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const hits = useMemo(() => searchTools(catalog, query), [catalog, query]);
  const searching = query.trim().length > 0;

  // 窄屏单列 / 列表模式：卡片内原地展开；网格模式：面板紧随被点卡片所在行
  const inlineExpand = viewMode === 'list' || layout.narrow;
  const columns = layout.narrow ? 1 : layout.twoCol ? 2 : 3;
  const rows = useMemo(() => {
    if (inlineExpand) return [];
    const out: ToolSection[][] = [];
    for (let i = 0; i < catalog.sections.length; i += columns) out.push(catalog.sections.slice(i, i + columns));
    return out;
  }, [catalog.sections, columns, inlineExpand]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mqNarrow = window.matchMedia(NARROW_QUERY);
    const mqTwo = window.matchMedia(TWO_COL_QUERY);
    const onChange = () => setLayout(readLayout());
    mqNarrow.addEventListener('change', onChange);
    mqTwo.addEventListener('change', onChange);
    return () => {
      mqNarrow.removeEventListener('change', onChange);
      mqTwo.removeEventListener('change', onChange);
    };
  }, []);

  // 展开面板后只在面板头掉到视口下方时才轻移，不再把刚点的卡片滚出视口
  useEffect(() => {
    const id = scrollTargetRef.current;
    if (!id) return;
    scrollTargetRef.current = null;
    const el = document.getElementById(`tools-detail-${id}`);
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.top > window.innerHeight * 0.62) {
      const reduce =
        typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollBy({ top: rect.top - window.innerHeight * 0.22, behavior: reduce ? 'auto' : 'smooth' });
    }
  }, [expanded]);

  useEffect(() => {
    if (restoreScroll === null || restoreScroll === undefined) return;
    const y = restoreScroll;
    const frame = requestAnimationFrame(() => {
      window.scrollTo(0, y);
      onScrollRestored?.();
    });
    return () => cancelAnimationFrame(frame);
  }, [restoreScroll, onScrollRestored]);

  const persistCollapsed = (open: Set<string>) => {
    const ids = catalog.sections.map((section) => section.id).filter((id) => !open.has(id));
    writeToolsCollapsed(ids);
  };

  const toggle = (id: string) => {
    const nextSet = new Set(expanded);
    if (nextSet.has(id)) {
      nextSet.delete(id);
    } else {
      if (!inlineExpand) nextSet.clear();
      nextSet.add(id);
      if (!inlineExpand) scrollTargetRef.current = id;
    }
    persistCollapsed(nextSet);
    setExpanded(nextSet);
  };

  const closeFromPanel = (id: string) => {
    toggle(id);
    requestAnimationFrame(() => cardRefs.current.get(id)?.focus({ preventScroll: true }));
  };

  const switchMode = (mode: ToolsViewMode) => {
    setViewMode(mode);
    writeToolsViewMode(mode);
  };

  const clearSearch = () => {
    setQuery('');
    searchInputRef.current?.focus();
  };

  const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape' && query.length > 0) {
      event.preventDefault();
      setQuery('');
      return;
    }
    if (event.key === 'Enter' && hits.length > 0) {
      event.preventDefault();
      onOpenTool(hits[0]!.ref.id);
    }
  };

  const toggleDeep = (sectionId: string) => {
    setDeepOpen((prev) => {
      const nextSet = new Set(prev);
      if (nextSet.has(sectionId)) nextSet.delete(sectionId);
      else nextSet.add(sectionId);
      return nextSet;
    });
  };

  const renderSectionRows = (section: ToolSection) => {
    const eleven = section.id === 'learning';
    const worldview = section.id === 'worldview';
    const atlas = sectionAtlasOf(section.id);
    return (
      <>
        {section.tools.map((tool) => (
          <ToolRow
            key={tool.id}
            tool={{ id: tool.id, title: tool.title, minutes: tool.minutes }}
            no={tool.no}
            read={progress.read.includes(tool.id)}
            onOpen={onOpenTool}
          />
        ))}
        {worldview ? (
          <>
            <SubcatToggle
              open={foundationOpen}
              tag={COPY.foundationTag}
              title={COPY.foundationTitle}
              desc={COPY.foundationDesc}
              onToggle={() => setFoundationOpen((v) => !v)}
            />
            {foundationOpen ? <FoundationSubcategory onOpenFoundation={onOpenFoundation} /> : null}
          </>
        ) : null}
        {eleven ? (
          <>
            <SubcatToggle
              open={nineOpen}
              tag={COPY.toolsNineTag}
              title={COPY.toolsNineTitle}
              desc={COPY.toolsNineDesc}
              onToggle={() => setNineOpen((v) => !v)}
            />
            {nineOpen ? (
              <NineSubcategory progress={progress} onOpenLesson={onOpenLesson} onOpenNineMap={onOpenNineMap} />
            ) : null}
          </>
        ) : null}
        {atlas ? (
          <>
            <SubcatToggle
              open={deepOpen.has(section.id)}
              title={COPY.sectionDeepRowTitle}
              desc={COPY.sectionDeepDesc}
              action={{
                href: sectionAtlasHash(section.id),
                label: COPY.sectionDeepOpen,
                onOpen: () => onOpenAtlas(section.id),
              }}
              onToggle={() => toggleDeep(section.id)}
            />
            {deepOpen.has(section.id) ? (
              <DeepSubcategory sectionId={section.id} onOpenAtlas={onOpenAtlas} />
            ) : null}
          </>
        ) : null}
      </>
    );
  };

  const renderCard = (section: ToolSection) => {
    const open = expanded.has(section.id);
    return (
      <ToolsSectionCard
        key={section.id}
        section={section}
        read={progress.read}
        open={open}
        onToggle={() => toggle(section.id)}
        panelId={inlineExpand ? undefined : `tools-detail-${section.id}`}
        buttonRef={(el) => {
          if (el) cardRefs.current.set(section.id, el);
          else cardRefs.current.delete(section.id);
        }}
      >
        {inlineExpand ? renderSectionRows(section) : undefined}
      </ToolsSectionCard>
    );
  };

  return (
    <div className="learn-page tools-page tools-overview">
      <ToolsHomeHeader sections={totals.sections} tools={totals.tools} readCount={readCount} onRandom={onRandom} />

      <ToolsContinueBar next={next} allRead={allRead} onOpen={onOpenTool} />

      <ToolsBookends catalog={catalog} read={progress.read} onOpenTool={onOpenTool} />

      <section className="tools-dir" aria-label={COPY.toolsSectionAria}>
        <div className="tools-section-head">
          <div className="tools-section-heading">
            <h2 className="tools-section-title">{COPY.toolsAllSections}</h2>
            <span className="tools-section-count tabular" aria-hidden="true">
              {totals.sections}
            </span>
          </div>
          <div className="tools-section-tools">
            <ToolsSearchBox value={query} onChange={setQuery} onKeyDown={onSearchKeyDown} inputRef={searchInputRef} />
            {searching ? null : (
              <div className="tools-view-toggle" role="group" aria-label={COPY.toolsViewToggleLabel}>
                <button
                  type="button"
                  className={`tools-view-btn${viewMode === 'grid' ? ' is-active' : ''}`}
                  aria-label={COPY.toolsViewGrid}
                  title={COPY.toolsViewGrid}
                  aria-pressed={viewMode === 'grid'}
                  onClick={() => switchMode('grid')}
                >
                  <IconGridView size={15} />
                </button>
                <button
                  type="button"
                  className={`tools-view-btn${viewMode === 'list' ? ' is-active' : ''}`}
                  aria-label={COPY.toolsViewList}
                  title={COPY.toolsViewList}
                  aria-pressed={viewMode === 'list'}
                  onClick={() => switchMode('list')}
                >
                  <IconListView size={15} />
                </button>
              </div>
            )}
          </div>
        </div>

        {searching ? (
          <ToolsSearchResults hits={hits} read={progress.read} onOpenTool={onOpenTool} onClear={clearSearch} />
        ) : (
          <div className={`tools-grid is-${viewMode}`}>
            {inlineExpand
              ? catalog.sections.map((section) => renderCard(section))
              : rows.map((row) => {
                  const openHere = row.filter((section) => expanded.has(section.id));
                  return (
                    <Fragment key={`row-${row[0]!.id}`}>
                      {row.map((section) => renderCard(section))}
                      {openHere.map((section) => (
                        <ToolsSectionPanel
                          key={section.id}
                          section={section}
                          read={progress.read}
                          onClose={() => closeFromPanel(section.id)}
                        >
                          {renderSectionRows(section)}
                        </ToolsSectionPanel>
                      ))}
                    </Fragment>
                  );
                })}
          </div>
        )}
      </section>
    </div>
  );
}