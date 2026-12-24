import { useMemo, useState } from 'react';
import {
  COPY,
  statsAvgHint,
  statsDayAction,
  statsDayAria,
  statsDayTip,
  statsDaysHint,
  statsHeatInsight,
  statsHeatSummary,
  statsHourPeak,
  statsHourTip,
  statsLengthMeta,
  statsLengthSummaryText,
  statsMaxDayHint,
  statsMonthDaysLabel,
  statsMonthInsight,
  statsMonthLabel,
  statsRhythmHeadline,
  statsStreakHint,
  statsWeekdayPeak,
  statsWeekdayTip,
  statsYearTotal,
} from '../design/copy.ts';
import { RECALL_KICKERS, statsYearLabel, weekdayShort } from '../design/viewLazyCopy.ts';
import { heatmap } from '../domain/notes/heat.ts';
import { dateKey, tagCounts, type NoteView } from '../domain/notes/view.ts';
import {
  computeOverview,
  hourSeries,
  latestActiveMonth,
  lengthSeries,
  monthDetail,
  peakIndex,
  shiftMonthKey,
  weekHourMatrix,
  weekdaySeries,
  yearSeries,
  type LengthBucketKey,
} from '../domain/notes/stats.ts';
import { monthPulse, rhythmProfile, todayCount, topTagShare } from '../domain/notes/statsInsights.ts';
import { heatTone, StatsHeatmap } from '../components/StatsHeatmap.tsx';
import { StatsHero } from '../components/stats/StatsHero.tsx';
import { StatsInsights } from '../components/stats/StatsInsights.tsx';
import { StatsRecallSection } from '../components/stats/StatsRecallSection.tsx';
import { StatsRhythmHeat } from '../components/stats/StatsRhythmHeat.tsx';
import { StatsTrendChart } from '../components/stats/StatsTrendChart.tsx';
import '../styles/views.css';
import '../styles/stats.css';
import '../styles/page.css';

const SECTION_HEAD = 'mb-5 flex items-center gap-2 font-display text-[14px] font-semibold tracking-[0.1em] text-[var(--ink)]';
const LEN_LABEL: Record<LengthBucketKey, string> = {
  le50: COPY.statsLenLe50,
  le150: COPY.statsLenLe150,
  le300: COPY.statsLenLe300,
  le600: COPY.statsLenLe600,
  gt600: COPY.statsLenGt600,
};

function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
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
  const currentYear = new Date(now).getFullYear();
  const currentMonth = new Date(now).getMonth() + 1;
  const currentYm = monthKey(currentYear, currentMonth);
  const [ym, setYm] = useState(() => monthKey(currentYear, latestActiveMonth(notes, currentYear) ?? currentMonth));
  const [metric, setMetric] = useState<'count' | 'chars'>('count');

  const overview = useMemo(() => computeOverview(notes, now), [notes, now]);
  const cells = useMemo(() => heatmap(notes, now, 365), [notes, now]);
  const year = Number(ym.slice(0, 4));
  const buckets = useMemo(() => yearSeries(notes, year), [notes, year]);
  const detail = useMemo(() => monthDetail(notes, ym), [notes, ym]);
  const hours = useMemo(() => hourSeries(notes), [notes]);
  const weekdays = useMemo(() => weekdaySeries(notes), [notes]);
  const lengths = useMemo(() => lengthSeries(notes), [notes]);
  const tags = useMemo(() => tagCounts(notes), [notes]);
  const matrix = useMemo(() => weekHourMatrix(notes), [notes]);
  const pulse = useMemo(() => monthPulse(notes, now), [notes, now]);
  const rhythm = useMemo(() => rhythmProfile(hours, weekdays), [hours, weekdays]);
  const todayNotes = useMemo(() => todayCount(notes, now), [notes, now]);
  const topTag = useMemo(() => topTagShare(tags), [tags]);

  const recentTotal = cells.reduce((sum, c) => sum + c.count, 0);
  const recentDays = cells.filter((c) => c.count > 0).length;
  const minYm = overview.firstDate ? overview.firstDate.slice(0, 7) : currentYm;
  const maxYm = overview.latestDate && overview.latestDate.slice(0, 7) > currentYm ? overview.latestDate.slice(0, 7) : currentYm;
  const minYear = Number(minYm.slice(0, 4));
  const maxYear = Number(maxYm.slice(0, 4));

  const pickYear = (target: number) => {
    if (target < minYear || target > maxYear) return;
    const month = latestActiveMonth(notes, target) ?? (target === currentYear ? currentMonth : 12);
    setYm(monthKey(target, month));
  };

  const yearCount = buckets.reduce((sum, b) => sum + b.count, 0);
  const yearChars = buckets.reduce((sum, b) => sum + b.chars, 0);
  const peakHour = peakIndex(hours);
  const peakWeekday = peakIndex(weekdays);
  const maxHour = Math.max(1, ...hours);
  const maxWeekday = Math.max(1, ...weekdays);
  const allTagTotal = tags.reduce((sum, t) => sum + t.count, 0) || 1;
  const topTags = tags.slice(0, 8);
  const maxTagCount = Math.max(1, ...topTags.map((t) => t.count));
  const today = dateKey(now);
  const detailMax = Math.max(1, detail.maxDayCount);
  const maxDay = detail.days.find((d) => d.count === detail.maxDayCount && d.count > 0)?.day ?? 0;
  const topLength = lengths.reduce((best, b) => (b.count > best.count ? b : best), lengths[0] ?? { key: 'le50' as LengthBucketKey, count: 0 });

  const cards = [
    { label: COPY.statsNotes, value: overview.total, unit: COPY.unitNotes, hint: COPY.statsNotesHint },
    { label: COPY.statsChars, value: overview.chars, unit: COPY.unitChars, hint: COPY.statsCharsHint },
    { label: COPY.statsDays, value: overview.days, unit: COPY.unitDays, hint: statsDaysHint(overview.firstDate, now) },
    { label: COPY.statsStreak, value: overview.currentStreak, unit: COPY.unitDays, hint: statsStreakHint(overview.longestStreak) },
    { label: COPY.statsMaxDay, value: overview.maxDayCount, unit: COPY.unitNotes, hint: statsMaxDayHint(overview.maxDayCountDate, now) },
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

      <StatsHero
        days={overview.days}
        streak={overview.currentStreak}
        firstDate={overview.firstDate}
        todayNotes={todayNotes}
        now={now}
        onWrite={onWrite}
      />

      <div className="stats-overview mt-4 grid grid-cols-3 gap-3 max-sm:grid-cols-2">
        {cards.map((item) => (
          <div key={item.label} className="stat-card">
            <div className="eyebrow !tracking-[0.14em]">{item.label}</div>
            <div className="stat-value">
              {item.value.toLocaleString('zh-CN')}
              <span className="ml-1.5 font-sans text-[11.5px] font-normal tracking-[0.08em] text-[var(--ink-muted)]">
                {item.unit}
              </span>
            </div>
            <div className="stats-card-hint tabular">{item.hint}</div>
          </div>
        ))}
      </div>

      {overview.total === 0 ? (
        <section className="panel panel-pad mt-4" aria-label={COPY.navStats}>
          <p className="empty-state">{COPY.statsEmpty}</p>
        </section>
      ) : (
        <>
          <StatsInsights overview={overview} pulse={pulse} rhythm={rhythm} topTag={topTag} onTag={onTag} />

          <section className="panel panel-pad mt-4" aria-label={COPY.statsMonthly}>
            <div className="stats-panel-head">
              <h2 className={`${SECTION_HEAD} !mb-0`}>{COPY.statsMonthly}</h2>
              <div className="stats-panel-controls">
                <div className="seg" role="group" aria-label={COPY.statsMonthly}>
                  <button
                    type="button"
                    className="seg-btn stats-nav-btn"
                    aria-label={COPY.statsYearPrev}
                    disabled={year <= minYear}
                    onClick={() => pickYear(year - 1)}
                  >
                    ‹
                  </button>
                  <span className="stats-seg-label tabular">{statsYearLabel(year)}</span>
                  <button
                    type="button"
                    className="seg-btn stats-nav-btn"
                    aria-label={COPY.statsYearNext}
                    disabled={year >= maxYear}
                    onClick={() => pickYear(year + 1)}
                  >
                    ›
                  </button>
                </div>
                <div className="seg" role="group" aria-label={COPY.statsTrendLabel}>
                  <button
                    type="button"
                    className="seg-btn"
                    aria-pressed={metric === 'count'}
                    onClick={() => setMetric('count')}
                  >
                    {COPY.statsMetricCount}
                  </button>
                  <button
                    type="button"
                    className="seg-btn"
                    aria-pressed={metric === 'chars'}
                    onClick={() => setMetric('chars')}
                  >
                    {COPY.statsMetricChars}
                  </button>
                </div>
              </div>
            </div>
            <p className="stats-panel-meta tabular">{statsYearTotal(yearCount, yearChars)}</p>
            <StatsTrendChart year={year} buckets={buckets} metric={metric} selectedKey={ym} onSelect={setYm} />
            <p className="stats-chart-hint">{COPY.statsTrendHint}</p>
          </section>

          <section className="panel panel-pad mt-4" aria-label={COPY.statsMonthTitle}>
            <div className="stats-panel-head">
              <h2 className={`${SECTION_HEAD} !mb-0`}>{COPY.statsMonthTitle}</h2>
              <div className="stats-month-nav">
                <button
                  type="button"
                  className="icon-btn stats-month-btn"
                  aria-label={COPY.statsPrevMonth}
                  disabled={ym <= minYm}
                  onClick={() => setYm(shiftMonthKey(ym, -1))}
                >
                  ‹
                </button>
                <span className="stats-month-label font-display tabular">{statsMonthLabel(detail.year, detail.month)}</span>
                <button
                  type="button"
                  className="icon-btn stats-month-btn"
                  aria-label={COPY.statsNextMonth}
                  disabled={ym >= maxYm}
                  onClick={() => setYm(shiftMonthKey(ym, 1))}
                >
                  ›
                </button>
              </div>
            </div>

            <dl className="stats-month-metrics">
              {[
                { label: COPY.statsNotes, value: detail.total, unit: COPY.unitNotes },
                { label: COPY.statsChars, value: detail.chars, unit: COPY.unitChars },
                { label: COPY.statsMaxDayCount, value: detail.maxDayCount, unit: COPY.unitNotes },
                { label: COPY.statsMaxDayChars, value: detail.maxDayChars, unit: COPY.unitChars },
                { label: COPY.statsMonthActive, value: detail.activeDays, unit: COPY.unitDays },
              ].map((item) => (
                <div key={item.label} className="stats-metric">
                  <dt className="stats-metric-label">{item.label}</dt>
                  <dd className="stats-metric-value tabular">
                    {item.value.toLocaleString('zh-CN')}
                    <span className="stats-metric-unit">{item.unit}</span>
                  </dd>
                </div>
              ))}
            </dl>

            {detail.total === 0 ? (
              <p className="stats-month-empty">{COPY.statsMonthEmpty}</p>
            ) : (
              <>
                <p className="stats-month-insight">
                  {statsMonthInsight(detail.month, detail.activeDays, detail.days.length, maxDay, detail.maxDayCount)}
                </p>
                <div
                  className="stats-days"
                  role="group"
                  aria-label={statsMonthDaysLabel(detail.year, detail.month)}
                  style={{ gridTemplateColumns: `repeat(${detail.days.length}, minmax(0, 1fr))` }}
                >
                  {detail.days.map((d) => {
                    const len = detail.days.length;
                    // 每 5 天一个刻度；月末最后一天与上一个刻度挨太近时省略，避免数字重叠
                    const showNum = d.day === 1 || d.day % 5 === 0 || (d.day === len && len % 5 >= 3);
                    const inner = (
                      <>
                        <span className="stats-day-area">
                          <span
                            className={`stats-day-bar${d.count === 0 ? ' is-empty' : ''}`}
                            style={{ height: d.count === 0 ? '3px' : `${Math.max(8, (d.count / detailMax) * 100)}%` }}
                          />
                        </span>
                        <span className="stats-day-num" aria-hidden="true">
                          {showNum ? d.day : ''}
                        </span>
                      </>
                    );
                    if (d.count > 0 && onDate) {
                      return (
                        <button
                          key={d.date}
                          type="button"
                          className={`stats-day stats-day-btn${d.date === today ? ' is-today' : ''}`}
                          title={statsDayTip(detail.month, d.day, d.count, d.chars)}
                          aria-label={statsDayAction(detail.month, d.day, d.count)}
                          onClick={() => onDate(d.date)}
                        >
                          {inner}
                        </button>
                      );
                    }
                    return (
                      <span
                        key={d.date}
                        className={`stats-day${d.date === today ? ' is-today' : ''}`}
                        title={statsDayTip(detail.month, d.day, d.count, d.chars)}
                        role="img"
                        aria-label={statsDayAria(detail.month, d.day, d.count)}
                      >
                        {inner}
                      </span>
                    );
                  })}
                </div>
                {onDate && <p className="stats-chart-hint">{COPY.statsDayFilterHint}</p>}
              </>
            )}
          </section>

          <section className="panel panel-pad mt-4" aria-label={COPY.statsHeatmap}>
            <div className="stats-panel-head">
              <h2 className={`${SECTION_HEAD} !mb-0`}>{COPY.statsHeatmap}</h2>
              <p className="stats-panel-meta !mb-0 tabular">
                {statsHeatSummary(recentTotal, recentDays)} · {statsHeatInsight(recentDays, cells.length)}
              </p>
            </div>
            <div className="mt-4">
              <StatsHeatmap cells={cells} onDate={onDate} />
            </div>
            <div className="mt-3 flex items-center gap-1.5 text-[11px] tracking-[0.06em] text-[var(--ink-muted)]">
              <span>{COPY.heatLow}</span>
              {[0, 1, 2, 3, 4].map((level) => (
                <span key={level} className="heat-box" style={{ background: heatTone(level) }} />
              ))}
              <span>{COPY.heatHigh}</span>
            </div>
          </section>

          <StatsRecallSection now={now} />
          <section className="panel panel-pad mt-4" aria-label={COPY.statsRhythm}>
            <div className="stats-panel-head">
              <h2 className={`${SECTION_HEAD} !mb-0`}>{COPY.statsRhythm}</h2>
              <p className="stats-panel-meta !mb-0 tabular">
                {statsRhythmHeadline(rhythm.peakHour, rhythm.peakHourCount)}
              </p>
            </div>
            <div className="stats-rhythm-heat-head">
              <h3 className="stats-subhead">{COPY.statsRhythmHeatTitle}</h3>
              <p className="stats-rhythm-meta">{COPY.statsRhythmHeatHint}</p>
            </div>
            <StatsRhythmHeat matrix={matrix} />
            <div className="stats-rhythm-grid">
              <div>
                <h3 className="stats-subhead">{COPY.statsHourSummary}</h3>
                <p className="stats-rhythm-meta tabular">
                  {peakHour >= 0 ? statsHourPeak(peakHour, hours[peakHour] ?? 0) : COPY.statsPeakEmpty}
                </p>
                <div
                  className="stats-hour-chart"
                  role="img"
                  aria-label={peakHour >= 0 ? statsHourPeak(peakHour, hours[peakHour] ?? 0) : COPY.statsPeakEmpty}
                >
                  {hours.map((n, h) => (
                    <span key={h} className="stats-hour-col" title={statsHourTip(h, n)}>
                      <span
                        className={`stats-hour-bar${n === 0 ? ' is-empty' : ''}${h === peakHour ? ' is-peak' : ''}`}
                        style={{ height: n === 0 ? '2px' : `${Math.max(6, (n / maxHour) * 100)}%` }}
                      />
                    </span>
                  ))}
                </div>
                <div className="stats-hour-axis tabular" aria-hidden="true">
                  {hours.map((_, h) => (
                    <span key={h}>{h === 0 || h === 6 || h === 12 || h === 18 || h === 23 ? h : ''}</span>
                  ))}
                </div>
              </div>
              <div>
                <h3 className="stats-subhead">{COPY.statsWeekdaySummary}</h3>
                <p className="stats-rhythm-meta tabular">
                  {peakWeekday >= 0 ? statsWeekdayPeak(weekdayShort(peakWeekday), weekdays[peakWeekday] ?? 0) : COPY.statsPeakEmpty}
                </p>
                <div
                  className="stats-week-grid"
                  role="img"
                  aria-label={
                    peakWeekday >= 0 ? statsWeekdayPeak(weekdayShort(peakWeekday), weekdays[peakWeekday] ?? 0) : COPY.statsPeakEmpty
                  }
                >
                  {weekdays.map((n, i) => (
                    <div
                      key={i}
                      className={`stats-week-col${i === peakWeekday ? ' is-peak' : ''}`}
                      title={statsWeekdayTip(weekdayShort(i), n)}
                    >
                      <span className="stats-week-track">
                        <span
                          className={`stats-week-bar${n === 0 ? ' is-empty' : ''}`}
                          style={{ height: n === 0 ? '3px' : `${Math.max(8, (n / maxWeekday) * 100)}%` }}
                        />
                      </span>
                      <span className="stats-week-name">{weekdayShort(i)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
          <section className="panel panel-pad mt-4" aria-label={COPY.statsLength}>
            <div className="stats-panel-head">
              <h2 className={`${SECTION_HEAD} !mb-0`}>{COPY.statsLength}</h2>
              <p className="stats-panel-meta !mb-0 tabular">
                {statsLengthSummaryText(
                  LEN_LABEL[topLength.key],
                  topLength.count,
                  overview.total > 0 ? Math.round((topLength.count / overview.total) * 100) : 0,
                )}
              </p>
            </div>
            <div className="stats-spectrum" aria-hidden="true">
              {lengths.map((b) =>
                b.count > 0 ? (
                  <span
                    key={b.key}
                    className={`stats-spectrum-seg seg-${b.key}`}
                    style={{ flexGrow: b.count }}
                    title={LEN_LABEL[b.key]}
                  />
                ) : null,
              )}
            </div>
            <ul className="flex flex-col gap-0.5">
              {lengths.map((b) => (
                <li key={b.key} className="stats-length-row">
                  <span className="stats-length-name">{LEN_LABEL[b.key]}</span>
                  <span className="bar-track">
                    <span
                      className="bar-fill"
                      style={{
                        width: `${overview.total > 0 && b.count > 0 ? Math.max(3, (b.count / overview.total) * 100) : 0}%`,
                      }}
                    />
                  </span>
                  <span className="tag-stat-meta tabular">{statsLengthMeta(b.count, overview.total)}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="panel panel-pad mt-4" aria-label={COPY.statsTags}>
            <h2 className={SECTION_HEAD}>{COPY.statsTags}</h2>
            {topTags.length === 0 ? (
              <p className="text-[13px] text-[var(--ink-muted)]">{COPY.statsNoTags}</p>
            ) : (
              <ul className="flex flex-col gap-0.5">
                {topTags.map((t) => (
                  <li key={t.key}>
                    <button type="button" onClick={() => onTag(t.name)} className="tag-stat-row">
                      <span className="tag-stat-name">#{t.name}</span>
                      <span className="bar-track">
                        <span className="bar-fill" style={{ width: `${Math.max(4, (t.count / maxTagCount) * 100)}%` }} />
                      </span>
                      <span className="tag-stat-meta tabular">{statsLengthMeta(t.count, allTagTotal)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <p className="stats-footnote">{COPY.statsLocalNote}</p>
        </>
      )}
    </div>
  );
}
