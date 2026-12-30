import { useEffect, useMemo, useRef, useState } from 'react';
import {
  COPY,
  statsAvgHint,
  statsDaysHint,
  statsHeatInsight,
  statsHeatSummary,
  statsMaxDayHint,
  statsStreakHint,
} from '../design/copy.ts';
import { RECALL_KICKERS, STATS_NAV_COPY } from '../design/viewLazyCopy.ts';
import { startOfLocalDay, type NoteView } from '../domain/notes/view.ts';
import { statsDerived } from '../domain/notes/statsDerived.ts';
import { readRecallEvents } from '../domain/recall/events.ts';
import { buildRecallReport, summarizeRecall } from '../domain/recall/recallReport.ts';
import { heatTone, StatsHeatmap } from '../components/stats/StatsHeatmap.tsx';
import { StatsOverviewCards, type StatsOverviewCard } from '../components/stats/StatsOverviewCards.tsx';
import { StatsGrowth } from '../components/stats/StatsGrowth.tsx';
import { StatsHero } from '../components/stats/StatsHero.tsx';
import { StatsInsights } from '../components/stats/StatsInsights.tsx';
import { StatsMonthlyPanel } from '../components/stats/StatsMonthlyPanel.tsx';
import { StatsRecallSection } from '../components/stats/StatsRecallSection.tsx';
import { StatsRhythmPanel } from '../components/stats/StatsRhythmPanel.tsx';
import { StatsFormPanels } from '../components/stats/StatsFormPanels.tsx';
import { DeferMount } from '../components/ui/DeferMount.tsx';
import '../styles/views.css';
import '../styles/stats.css';
import '../styles/stats-look.css';
import '../styles/page.css';
import '../styles/recall-lens.css';

type ChapterKey = 'now' | 'time' | 'rhythm' | 'theme';

const CHAPTERS: ReadonlyArray<{ key: ChapterKey; id: string; label: string }> = [
  { key: 'now', id: 'stats-sec-now', label: STATS_NAV_COPY.tocNow },
  { key: 'time', id: 'stats-sec-time', label: STATS_NAV_COPY.tocTime },
  { key: 'rhythm', id: 'stats-sec-rhythm', label: STATS_NAV_COPY.tocRhythm },
  { key: 'theme', id: 'stats-sec-theme', label: STATS_NAV_COPY.tocTheme },
];

function scrollToSection(id: string): void {
  const el = document.getElementById(id);
  if (!el) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
}

/** 吸顶胶囊章节导航：追踪视口当前所在章，点击平滑滚动直达。 */
function StatsToc({ hasData }: { hasData: boolean }) {
  const [active, setActive] = useState<ChapterKey>('now');
  const [stuck, setStuck] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || !navRef.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setStuck(entry.intersectionRatio < 1);
      },
      { rootMargin: '-64px 0px 0px 0px', threshold: [0, 1] },
    );
    observer.observe(navRef.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const hit = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (!hit) return;
        const found = CHAPTERS.find((c) => c.id === hit.target.id);
        if (found) setActive(found.key);
      },
      { rootMargin: '-15% 0px -65% 0px', threshold: 0 },
    );
    for (const c of CHAPTERS) {
      const el = document.getElementById(c.id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [hasData]);

  const items = hasData ? CHAPTERS : CHAPTERS.slice(0, 1);
  return (
    <nav ref={navRef} className={`stats-toc-wrap${stuck ? ' is-stuck' : ''}`} aria-label={STATS_NAV_COPY.tocLabel}>
      <div className="stats-toc">
        {items.map((c) => (
          <button
            key={c.key}
            type="button"
            className={`stats-toc-btn${active === c.key ? ' is-active' : ''}`}
            aria-current={active === c.key ? 'location' : undefined}
            onClick={() => {
              setActive(c.key);
              scrollToSection(c.id);
            }}
          >
            {c.label}
          </button>
        ))}
      </div>
    </nav>
  );
}

export function StatsView({
  notes,
  now,
  onTag,
  onDate,
  onWrite,
}: {
  notes: NoteView[];
  now: number;
  onTag: (name: string) => void;
  onDate?: (date: string) => void;
  onWrite?: () => void;
}) {
  // 统计量都是按天/按年口径：用当天零点代替分钟时钟，避免每分钟重算；结果按笔记快照缓存，重复进入直接命中（M95-02）
  const dayNow = useMemo(() => startOfLocalDay(now), [now]);
  const derived = useMemo(() => statsDerived(notes, dayNow), [notes, dayNow]);
  const { overview, cells, hours, weekdays, lengths, tags, matrix, pulse, rhythm, todayNotes, topTag } = derived;
  const recall = useMemo(() => {
    const events = readRecallEvents();
    return { report: buildRecallReport(events, dayNow), todayLook: summarizeRecall(events, dayNow) };
  }, [dayNow]);

  const recentTotal = cells.reduce((sum, c) => sum + c.count, 0);
  const recentDays = cells.filter((c) => c.count > 0).length;
  const allTagTotal = tags.reduce((sum, t) => sum + t.count, 0) || 1;
  const topTags = tags.slice(0, 8);
  const maxDayDrill = overview.maxDayCountDate && onDate ? () => onDate(overview.maxDayCountDate!) : undefined;

  const cards: StatsOverviewCard[] = [
    {
      label: COPY.statsNotes,
      value: overview.total,
      unit: COPY.unitNotes,
      hint: COPY.statsNotesHint,
      onSelect:
        overview.total > 0
          ? () => {
              window.location.hash = '#/';
            }
          : undefined,
    },
    { label: COPY.statsChars, value: overview.chars, unit: COPY.unitChars, hint: COPY.statsCharsHint },
    {
      label: COPY.statsDays,
      value: overview.days,
      unit: COPY.unitDays,
      hint: statsDaysHint(overview.firstDate, dayNow),
      onSelect: overview.days > 0 ? () => scrollToSection('stats-year-heat') : undefined,
    },
    {
      label: COPY.statsStreak,
      value: overview.currentStreak,
      unit: COPY.unitDays,
      hint: statsStreakHint(overview.longestStreak),
    },
    {
      label: COPY.statsMaxDay,
      value: overview.maxDayCount,
      unit: COPY.unitNotes,
      hint: statsMaxDayHint(overview.maxDayCountDate, dayNow),
      onSelect: maxDayDrill,
    },
    { label: COPY.statsAvg, value: overview.avgChars, unit: COPY.unitChars, hint: statsAvgHint() },
  ];

  return (
    <div className="pb-12 stats-page">
      <div className="page-head">
        <div className="page-head-main">
          <p className="page-kicker">{RECALL_KICKERS.stats}</p>
          <h1 className="page-title">{COPY.navStats}</h1>
          <p className="page-sub">{COPY.statsSub}</p>
        </div>
      </div>

      <StatsToc hasData={overview.total > 0} />

      <section id="stats-sec-now" className="stats-chapter stats-chapter-first" aria-label={STATS_NAV_COPY.tocNow}>
        <StatsHero
          streak={overview.currentStreak}
          longestStreak={overview.longestStreak}
          firstDate={overview.firstDate}
          todayNotes={todayNotes}
          todayLook={recall.todayLook}
          now={dayNow}
          onWrite={onWrite}
        />

        {overview.total > 0 && (
          <div className="stats-recall-now">
            <StatsRecallSection report={recall.report} />
          </div>
        )}

        <div className="stats-ledger panel">
          <StatsOverviewCards cards={cards} />
          {overview.total > 0 && <StatsGrowth days={overview.days} />}
        </div>

        {overview.total === 0 ? (
          <section className="paper-empty stats-empty-panel" aria-label={COPY.navStats}>
            <p className="empty-state">{COPY.statsEmpty}</p>
          </section>
        ) : (
          <StatsInsights pulse={pulse} rhythm={rhythm} topTag={topTag} onTag={onTag} />
        )}
      </section>

      {overview.total > 0 && (
        <>
          <section id="stats-sec-time" className="stats-chapter" aria-label={STATS_NAV_COPY.tocTime}>
            <DeferMount minHeight={1040}>
              <StatsMonthlyPanel notes={notes} now={dayNow} onDate={onDate} />
              <section id="stats-year-heat" className="panel stats-heat-panel" aria-label={COPY.statsHeatmap}>
                <div className="stats-panel-head !mb-0">
                  <h2 className="stats-section-title">{COPY.statsHeatmap}</h2>
                  <p className="stats-panel-meta !mb-0 tabular">
                    {statsHeatSummary(recentTotal, recentDays)} · {statsHeatInsight(recentDays, cells.length)}
                  </p>
                </div>
                <div className="stats-year-heat mt-4">
                  <StatsHeatmap cells={cells} onDate={onDate} />
                </div>
                <div className="stats-heat-legend">
                  <span>{COPY.heatLow}</span>
                  {[0, 1, 2, 3, 4].map((level) => (
                    <span key={level} className="heat-box" style={{ background: heatTone(level) }} />
                  ))}
                  <span>{COPY.heatHigh}</span>
                </div>
              </section>
            </DeferMount>
          </section>

          <section id="stats-sec-rhythm" className="stats-chapter" aria-label={STATS_NAV_COPY.tocRhythm}>
            <DeferMount minHeight={820}>
              <StatsRhythmPanel hours={hours} weekdays={weekdays} matrix={matrix} rhythm={rhythm} />
            </DeferMount>
          </section>

          <section id="stats-sec-theme" className="stats-chapter" aria-label={STATS_NAV_COPY.tocTheme}>
            <DeferMount minHeight={980}>
              <StatsFormPanels
                lengths={lengths}
                total={overview.total}
                topTags={topTags}
                allTagTotal={allTagTotal}
                onTag={onTag}
              />
              <p className="stats-footnote tabular">{COPY.statsLocalNote}</p>
            </DeferMount>
          </section>
        </>
      )}
    </div>
  );
}
