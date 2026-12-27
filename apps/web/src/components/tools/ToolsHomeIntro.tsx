/** 思维工具首页的页头、续读条与三栏叙事带（M108-01 拆出；本卡改版：卷首 — 九板块总览带 — 尾声）。 */
import { useState } from 'react';
import { toolsStats } from '../../design/copy.ts';
import { ATLAS_COPY as COPY, toolsBookendMeta, toolsOverviewCellAria } from '../../design/learnAtlasCopy.ts';
import type { LearnProgress } from '../../domain/learn/progress.ts';
import { bookendAtlas, type BookendKind } from '../../domain/tools/atlas/bookends.ts';
import { epilogueRef, prefaceRef, sectionProgress } from '../../domain/tools/tools.ts';
import type { ToolRef, ToolsCatalog } from '../../domain/tools/types.ts';
import { IconArrowRight, IconBook, IconInfo, IconShuffle } from '../icons/Icon.tsx';

interface HeaderProps {
  sections: number;
  tools: number;
  readCount: number;
  onRandom: () => void;
}

export function ToolsHomeHeader({ sections, tools, readCount, onRandom }: HeaderProps) {
  const [infoOpen, setInfoOpen] = useState(false);
  return (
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
          <p className="tools-home-stats tabular">{toolsStats(sections, tools, readCount)}</p>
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
        <button type="button" className="btn btn-primary btn-sm" title={COPY.toolsRandomAria} onClick={onRandom}>
          <IconShuffle size={14} />
          {COPY.toolsRandom}
        </button>
      </div>
    </header>
  );
}

interface ContinueProps {
  next: ToolRef;
  allRead: boolean;
  onOpen: (id: string) => void;
}

export function ToolsContinueBar({ next, allRead, onOpen }: ContinueProps) {
  return (
    <a
      className="tools-continue"
      href={`#/learn/${encodeURIComponent(next.id)}`}
      onClick={(e) => {
        e.preventDefault();
        onOpen(next.id);
      }}
    >
      <span className="tools-continue-icon" aria-hidden="true">
        <IconBook size={17} />
      </span>
      <span className="tools-continue-body">
        <span className="tools-continue-label">{allRead ? COPY.toolsContinueRestart : COPY.toolsContinue}</span>
        <span className="tools-continue-title">{next.title}</span>
      </span>
      <span className="tools-continue-side">
        <span className="tools-continue-section">
          {next.sectionOrdinal} {next.sectionName}
        </span>
        <IconArrowRight size={14} className="tools-continue-arrow" />
      </span>
    </a>
  );
}

interface BandProps {
  catalog: ToolsCatalog;
  read: LearnProgress['read'];
  onOpenTool: (id: string) => void;
  onOpenOverview: (sectionId?: string | null) => void;
  onOpenBookend: (kind: BookendKind, chapterKey?: string | null) => void;
}

/** 首页三栏叙事带：左「卷首」、中「九板块总览带」、右「尾声」。
 *  两张书挡卡点主区进拆解页，右侧小链接直达原文；九格点格进入总图并选中该板块。 */
export function ToolsHomeBand({ catalog, read, onOpenOverview, onOpenBookend }: BandProps) {
  const preface = prefaceRef(catalog);
  const epilogue = epilogueRef(catalog);

  const bookendCard = (kind: BookendKind, ref: ToolRef) => {
    const isRead = read.includes(ref.id);
    const atlas = bookendAtlas(kind);
    const tag = kind === 'preface' ? COPY.toolsPrefaceTag : COPY.toolsEpilogueTag;
    return (
      <article className={`tools-band-bookend tools-band-bookend--${kind}${isRead ? ' is-read' : ''}`}>
        <button
          type="button"
          className="tools-band-bookend-main"
          onClick={() => onOpenBookend(kind)}
        >
          <span className="tools-band-tags">
            <span className="tools-band-tag">{tag}</span>
            {isRead ? <span className="tools-band-read-state">{COPY.toolsBookendReadDone}</span> : null}
          </span>
          <span className="tools-band-bookend-title">{atlas.title}</span>
          <span className="tools-band-bookend-sub">{atlas.subtitle}</span>
          <span className="tools-band-bookend-foot">
            <span className="tools-band-bookend-go">
              {COPY.toolsBookendOpen}
              <IconArrowRight size={13} />
            </span>
            <span className="tools-band-bookend-meta tabular">{toolsBookendMeta(kind, atlas.chapters.length)}</span>
          </span>
        </button>
      </article>
    );
  };

  return (
    <section className="tools-home-band" aria-label={COPY.toolsOverviewBandAria}>
      {bookendCard('preface', preface)}
      <div className="tools-band-overview">
        <div className="tools-band-overview-head">
          <div>
            <h2 className="tools-band-title">{COPY.toolsOverviewBandTitle}</h2>
            <p className="tools-band-hint">{COPY.toolsOverviewBandHint}</p>
          </div>
          <button
            type="button"
            className="tools-band-open"
            onClick={() => onOpenOverview(null)}
          >
            {COPY.toolsOverviewBandOpen} →
          </button>
        </div>
        <ul className="tools-band-grid">
          {catalog.sections.map((section) => {
            const progress = sectionProgress(section, read);
            return (
              <li key={section.id}>
                <button
                  type="button"
                  className="tools-band-cell"
                  aria-label={toolsOverviewCellAria(section.ordinal, section.name, progress.read, progress.total)}
                  onClick={() => onOpenOverview(section.id)}
                >
                  <span className="tools-band-cell-ord tabular">{section.ordinal}</span>
                  <span className="tools-band-cell-name">{section.name}</span>
                  <span className="tools-band-cell-pct tabular">
                    {progress.read}/{progress.total}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      {bookendCard('epilogue', epilogue)}
    </section>
  );
}