/** 思维工具首页的页头、续读条与卷首/尾声紧凑条（M108-01 从 ToolsHome 拆出，保持单文件短小）。 */
import { useState } from 'react';
import { COPY, learnMinutes, toolsStats } from '../../design/copy.ts';
import type { LearnProgress } from '../../domain/learn/progress.ts';
import { epilogueRef, prefaceRef } from '../../domain/tools/tools.ts';
import type { ToolRef, ToolsCatalog } from '../../domain/tools/types.ts';
import { IconArrowRight, IconBook, IconCheck, IconInfo, IconShuffle } from '../icons/Icon.tsx';
import { PresetIcon } from '../ui/PresetIcon.tsx';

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

interface BookendsProps {
  catalog: ToolsCatalog;
  read: LearnProgress['read'];
  onOpenTool: (id: string) => void;
}

export function ToolsBookends({ catalog, read, onOpenTool }: BookendsProps) {
  const bookend = (ref: ToolRef, tag: string, icon: string) => {
    const isRead = read.includes(ref.id);
    return (
      <a
        href={`#/learn/${encodeURIComponent(ref.id)}`}
        className={`tools-bookend tools-group tools-group-bookend${isRead ? ' is-read' : ''}`}
        onClick={(e) => {
          e.preventDefault();
          onOpenTool(ref.id);
        }}
      >
        <PresetIcon icon={icon} size={24} />
        <span className="tools-bookend-tag">{tag}</span>
        <span className="tools-bookend-title">{ref.title}</span>
        <span className="tools-bookend-meta tabular">
          {isRead ? (
            <>
              <IconCheck size={12} />
              <span className="sr-only">{COPY.learnReadDone}</span>
            </>
          ) : (
            learnMinutes(ref.minutes)
          )}
        </span>
      </a>
    );
  };

  return (
    <nav className="tools-bookends" aria-label={COPY.toolsBookendsAria}>
      {bookend(prefaceRef(catalog), COPY.toolsPrefaceTag, '📖')}
      {bookend(epilogueRef(catalog), COPY.toolsEpilogueTag, '🔖')}
    </nav>
  );
}