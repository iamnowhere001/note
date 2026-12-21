import { useMemo, useState } from 'react';
import {
  COPY,
  WEEKDAY_SHORT,
  statsAvgHint,
  statsBarTip,
  statsDaysHint,
  statsDayAria,
  statsDayTip,
  statsHeatSummary,
  statsHourPeak,
  statsHourTip,
  statsLengthMeta,
  statsMaxDayHint,
  statsMonthDaysLabel,
  statsMonthLabel,
  statsStreakHint,
  statsWeekdayPeak,
  statsWeekdayTip,
  statsYearTotal,
} from '../design/copy.ts';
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
  weekdaySeries,
  yearSeries,
  type LengthBucketKey,
} from '../domain/notes/stats.ts';
import { heatTone, StatsHeatmap } from '../components/StatsHeatmap.tsx';
import '../styles/views.css';
import '../styles/stats.css';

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

/** 柱顶数字紧凑显示：过千缩写，避免窄柱被长数字撑破 */
function compactNumber(value: number): string {
  if (value >= 10000) return `${(value / 10000).toFixed(value >= 100000 ? 0 : 1)}万`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}千`;
  return value.toLocaleString('zh-CN');
}

export function StatsView({
  notes,
  now,
  onTag,
  onDate,
}: {
  notes: NoteView[];
  now: number;
  onTag: (name: string) => void;
  onDate?: (date: string) => void;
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
  const metricVals = buckets.map((b) => (metric === 'count' ? b.count : b.chars));
  const maxMetric = Math.max(1, ...metricVals);
  const detailMax = Math.max(1, detail.maxDayCount);
  const peakHour = peakIndex(hours);
  const peakWeekday = peakIndex(weekdays);
  const maxHour = Math.max(1, ...hours);
  const maxWeekday = Math.max(1, ...weekdays);
  const allTagTotal = tags.reduce((sum, t) => sum + t.count, 0) || 1;
  const topTags = tags.slice(0, 8);
  const maxTagCount = Math.max(1, ...topTags.map((t) => t.count));
  const today = dateKey(now);

  const cards = [
    { label: COPY.statsNotes, value: overview.total, unit: '张', hint: COPY.statsNotesHint },
    { label: COPY.statsChars, value: overview.chars, unit: '字', hint: COPY.statsCharsHint },
    { label: COPY.statsDays, value: overview.days, unit: '天', hint: statsDaysHint(overview.firstDate, now) },
    { label: COPY.statsStreak, value: overview.currentStreak, unit: '天', hint: statsStreakHint(overview.longestStreak) },
    { label: COPY.statsMaxDay, value: overview.maxDayCount, unit: '张', hint: statsMaxDayHint(overview.maxDayCountDate, now) },
    { label: COPY.statsAvg, value: overview.avgChars, unit: '字', hint: statsAvgHint(overview.maxDayChars) },
  ];

  return (
    <div className="pb-12">
      <div className="page-head">
        <div className="page-head-main">
          <h1 className="page-title">{COPY.navStats}</h1>
          <p className="page-sub">{COPY.statsSub}</p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 max-sm:grid-cols-2">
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
                  <span className="stats-seg-label tabular">{year}年</span>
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
            <div className="bar-chart">
              {buckets.map((b, i) => {
                const value = metricVals[i] ?? 0;
                const active = b.key === ym;
                const label = `${Number(b.key.slice(5, 7))}月`;
                return (
                  <button
                    key={b.key}
                    type="button"
                    className={`bar-col stats-bar-col${active ? ' is-active' : ''}`}
                    aria-pressed={active}
                    aria-label={`${statsMonthLabel(Number(b.key.slice(0, 4)), Number(b.key.slice(5, 7)))}，${b.count} 张，${b.chars} 字`}
                    title={statsBarTip(label, b.count, b.chars)}
                    onClick={() => setYm(b.key)}
                  >
                    <span className="bar-count">{value > 0 ? compactNumber(value) : ''}</span>
                    <span
                      className={`bar${value === 0 ? ' is-empty' : ''}`}
                      style={{ height: value === 0 ? '3px' : `${Math.max(6, (value / maxMetric) * 100)}%` }}
                    />
                    <span className="bar-name">{b.label}</span>
                  </button>
                );
              })}
            </div>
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
                { label: COPY.statsNotes, value: detail.total, unit: '张' },
                { label: COPY.statsChars, value: detail.chars, unit: '字' },
                { label: COPY.statsMaxDayCount, value: detail.maxDayCount, unit: '张' },
                { label: COPY.statsMaxDayChars, value: detail.maxDayChars, unit: '字' },
                { label: COPY.statsMonthActive, value: detail.activeDays, unit: '天' },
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
                  return (
                    <span
                      key={d.date}
                      className={`stats-day${d.date === today ? ' is-today' : ''}`}
                      title={statsDayTip(detail.month, d.day, d.count, d.chars)}
                      role="img"
                      aria-label={statsDayAria(detail.month, d.day, d.count)}
                    >
                      <span className="stats-day-area">
                        <span
                          className={`stats-day-bar${d.count === 0 ? ' is-empty' : ''}`}
                          style={{ height: d.count === 0 ? '3px' : `${Math.max(8, (d.count / detailMax) * 100)}%` }}
                        />
                      </span>
                      <span className="stats-day-num" aria-hidden="true">
                        {showNum ? d.day : ''}
                      </span>
                    </span>
                  );
                })}
              </div>
            )}
          </section>

          <section className="panel panel-pad mt-4" aria-label={COPY.statsHeatmap}>
            <div className="stats-panel-head">
              <h2 className={`${SECTION_HEAD} !mb-0`}>{COPY.statsHeatmap}</h2>
              <p className="stats-panel-meta !mb-0 tabular">{statsHeatSummary(recentTotal, recentDays)}</p>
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

          <section className="panel panel-pad mt-4" aria-label={COPY.statsRhythm}>
            <h2 className={SECTION_HEAD}>{COPY.statsRhythm}</h2>
            <div className="stats-rhythm-grid">
              <div>
                <h3 className="stats-subhead">{COPY.statsHourTitle}</h3>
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
                <h3 className="stats-subhead">{COPY.statsWeekdayTitle}</h3>
                <p className="stats-rhythm-meta tabular">
                  {peakWeekday >= 0 ? statsWeekdayPeak(`周${WEEKDAY_SHORT[peakWeekday]}`, weekdays[peakWeekday] ?? 0) : COPY.statsPeakEmpty}
                </p>
                <div
                  className="stats-week-grid"
                  role="img"
                  aria-label={
                    peakWeekday >= 0 ? statsWeekdayPeak(`周${WEEKDAY_SHORT[peakWeekday]}`, weekdays[peakWeekday] ?? 0) : COPY.statsPeakEmpty
                  }
                >
                  {weekdays.map((n, i) => (
                    <div
                      key={i}
                      className={`stats-week-col${i === peakWeekday ? ' is-peak' : ''}`}
                      title={statsWeekdayTip(`周${WEEKDAY_SHORT[i]}`, n)}
                    >
                      <span className="stats-week-track">
                        <span
                          className={`stats-week-bar${n === 0 ? ' is-empty' : ''}`}
                          style={{ height: n === 0 ? '3px' : `${Math.max(8, (n / maxWeekday) * 100)}%` }}
                        />
                      </span>
                      <span className="stats-week-name">周{WEEKDAY_SHORT[i]}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section className="panel panel-pad mt-4" aria-label={COPY.statsLength}>
            <h2 className={SECTION_HEAD}>{COPY.statsLength}</h2>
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
        </>
      )}
    </div>
  );
}