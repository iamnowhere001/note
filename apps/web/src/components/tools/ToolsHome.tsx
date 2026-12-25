/** 思维工具首页（M97-01，对齐知识库总览）：画布页头 + 书签式续读 + 卷首/尾声紧凑条 +
 *  「全部板块 9」网格/列表切换 + 三列板块卡片（网格在网格下展开整行面板，列表在行下原地展开）。 */
import { useEffect, useState } from 'react';
import { COPY, learnMinutes, sectionDeepTitle, toolsStats } from '../../design/copy.ts';
import type { LearnProgress } from '../../domain/learn/progress.ts';
import {
  readToolsCollapsed,
  readToolsViewMode,
  writeToolsCollapsed,
  writeToolsViewMode,
  type ToolsViewMode,
} from '../../domain/tools/prefs.ts';
import { sectionAtlasOf } from '../../domain/tools/sectionAtlas.ts';
import { epilogueRef, nextToolToRead, prefaceRef, toolReadCount, toolTotals } from '../../domain/tools/tools.ts';
import type { ToolsCatalog, ToolSection } from '../../domain/tools/types.ts';
import { IconArrowRight, IconBook, IconInfo, IconShuffle } from '../icons/Icon.tsx';
import { IconGridView, IconListView } from '../icons/IconDocs.tsx';
import { PresetIcon } from '../ui/PresetIcon.tsx';
import { DeepSubcategory, FoundationSubcategory, NineSubcategory, SubcatToggle, ToolRow } from './ToolsSubcats.tsx';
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
}: Props) {
  const totals = toolTotals(catalog);
  const readCount = toolReadCount(catalog, progress.read);
  const next = nextToolToRead(catalog, progress.read);
  const [infoOpen, setInfoOpen] = useState(false);
  const [narrow, setNarrow] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(max-width: 40em)').matches,
  );
  const [viewMode, setViewMode] = useState<ToolsViewMode>(() => readToolsViewMode());
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    const collapsed = readToolsCollapsed();
    if (!collapsed) return new Set();
    const closed = new Set(collapsed);
    return new Set(catalog.sections.filter((section) => !closed.has(section.id)).map((section) => section.id));
  });
  const [scrollTarget, setScrollTarget] = useState<string | null>(null);
  const [nineOpen, setNineOpen] = useState(true);
  const [foundationOpen, setFoundationOpen] = useState(true);
  const [deepOpen, setDeepOpen] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (!scrollTarget) return;
    const el = document.getElementById(`tools-detail-${scrollTarget}`);
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.top > window.innerHeight * 0.72 || rect.bottom < 0) el.scrollIntoView({ block: 'nearest' });
    setScrollTarget(null);
  }, [scrollTarget]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 40em)');
    const onChange = () => setNarrow(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // 窄屏单列时网格卡片与列表一样在卡片下方原地展开，不把面板甩到九张卡片之后
  const inlineExpand = viewMode === 'list' || narrow;

  useEffect(() => {
    // 切到视图模式或收起面板时清掉待滚动目标，避免下一帧误滚
    if (inlineExpand) setScrollTarget(null);
  }, [inlineExpand]);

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
      if (!inlineExpand) setScrollTarget(id);
    }
    persistCollapsed(nextSet);
    setExpanded(nextSet);
  };

  const switchMode = (mode: ToolsViewMode) => {
    setViewMode(mode);
    writeToolsViewMode(mode);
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
        {(section.extras ?? []).map((extra) => (
          <ToolRow
            key={extra.id}
            tool={{ id: extra.id, title: extra.title, minutes: extra.minutes }}
            no={null}
            muted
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
              tag={COPY.sectionDeepTag}
              title={sectionDeepTitle(section.name)}
              desc={COPY.sectionDeepDesc}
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

  const preface = prefaceRef(catalog);
  const epilogue = epilogueRef(catalog);
  const nextHref = `#/learn/${encodeURIComponent(next.id)}`;
  const openSections = catalog.sections.filter((section) => expanded.has(section.id));

  const bookend = (ref: typeof preface, tag: string, icon: string) => (
    <a
      href={`#/learn/${encodeURIComponent(ref.id)}`}
      className="tools-bookend tools-group tools-group-bookend"
      onClick={(e) => {
        e.preventDefault();
        onOpenTool(ref.id);
      }}
    >
      <PresetIcon icon={icon} size={24} />
      <span className="tools-bookend-tag">{tag}</span>
      <span className="tools-bookend-title">{ref.title}</span>
      <span className="tools-bookend-meta tabular">{learnMinutes(ref.minutes)}</span>
    </a>
  );

  return (
    <div className="learn-page tools-page tools-overview">
      <header className="tools-overview-head">
        <div className="tools-overview-heading">
          <h1 className="tools-home-title">{COPY.toolsTitle}</h1>
          <span
            className="tools-stats-wrap"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setInfoOpen(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && infoOpen) {
                e.preventDefault();
                setInfoOpen(false);
              }
            }}
          >
            <p className="tools-home-stats tabular">{toolsStats(totals.sections, totals.tools, readCount)}</p>
            <button
              type="button"
              className="tools-info-btn"
              aria-label={COPY.toolsStatsInfoLabel}
              aria-expanded={infoOpen}
              aria-describedby={infoOpen ? 'tools-stats-info' : undefined}
              onClick={() => setInfoOpen((v) => !v)}
            >
              <IconInfo size={13} />
            </button>
            {infoOpen ? (
              <span role="tooltip" id="tools-stats-info" className="tools-info-pop">
                {COPY.toolsStatsInfo}
              </span>
            ) : null}
          </span>
        </div>
        <div className="tools-home-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={onRandom}>
            <IconShuffle size={14} />
            {COPY.toolsRandom}
          </button>
        </div>
      </header>

      <a
        className="tools-continue"
        href={nextHref}
        onClick={(e) => {
          e.preventDefault();
          onOpenTool(next.id);
        }}
      >
        <span className="tools-continue-icon" aria-hidden="true">
          <IconBook size={17} />
        </span>
        <span className="tools-continue-body">
          <span className="tools-continue-label">{COPY.toolsContinue}</span>
          <span className="tools-continue-title">{next.title}</span>
        </span>
        <span className="tools-continue-side">
          <span className="tools-continue-section">
            {next.sectionOrdinal} {next.sectionName}
          </span>
          <IconArrowRight size={14} className="tools-continue-arrow" />
        </span>
      </a>

      <nav className="tools-bookends" aria-label={COPY.toolsBookendsAria}>
        {bookend(preface, COPY.toolsPrefaceTag, '📖')}
        {bookend(epilogue, COPY.toolsEpilogueTag, '🔖')}
      </nav>

      <section className="tools-dir" aria-label={COPY.toolsSectionAria}>
        <div className="tools-section-head">
          <div className="tools-section-heading">
            <h2 className="tools-section-title">{COPY.toolsAllSections}</h2>
            <span className="tools-section-count tabular" aria-hidden="true">
              {totals.sections}
            </span>
          </div>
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
        </div>

        <div className={`tools-grid is-${viewMode}`}>
          {catalog.sections.map((section) => {
            const open = expanded.has(section.id);
            return (
              <ToolsSectionCard
                key={section.id}
                section={section}
                read={progress.read}
                open={open}
                onToggle={() => toggle(section.id)}
              >
                {inlineExpand ? renderSectionRows(section) : undefined}
              </ToolsSectionCard>
            );
          })}
        </div>

        {!inlineExpand && openSections.length > 0 ? (
          <div className="tools-details">
            {openSections.map((section) => (
              <ToolsSectionPanel
                key={section.id}
                section={section}
                read={progress.read}
                onClose={() => toggle(section.id)}
              >
                {renderSectionRows(section)}
              </ToolsSectionPanel>
            ))}
          </div>
        ) : null}
      </section>
    </div>
  );
}
