/** 月度趋势 × 月度记录下钻面板：年 → 月 → 日 状态内聚在同一张纸面，点柱即刻看到当月明细变化。 */
import { useMemo, useState } from 'react';
import {
  COPY,
  statsDayAction,
  statsDayAria,
  statsDayTip,
  statsMonthDaysLabel,
  statsMonthInsight,
  statsMonthLabel,
  statsYearTotal,
} from '../../design/copy.ts';
import { statsYearLabel } from '../../design/viewLazyCopy.ts';
import { latestActiveMonth, monthDetail, shiftMonthKey, yearSeries } from '../../domain/notes/stats.ts';
import type { NoteView } from '../../domain/notes/view.ts';
import { StatsTrendChart } from './StatsTrendChart.tsx';

interface Props {
  notes: NoteView[];
  now: number;
  onDate?: (date: string) => void;
}

function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function StatsMonthlyPanel({ notes, now, onDate }: Props) {
  const currentYear = new Date(now).getFullYear();
  const currentMonth = new Date(now).getMonth() + 1;
  const currentYm = monthKey(currentYear, currentMonth);
  const [ym, setYm] = useState(() => monthKey(currentYear, latestActiveMonth(notes, currentYear) ?? currentMonth));
  const [metric, setMetric] = useState<'count' | 'chars'>('count');

  const year = Number(ym.slice(0, 4));
  const buckets = useMemo(() => yearSeries(notes, year), [notes, year]);
  const detail = useMemo(() => monthDetail(notes, ym), [notes, ym]);

  // 边界来自全部月份键的最小/最大年月，跨年数据同样可回溯
  const { minYm, maxYm } = useMemo(() => {
    let min = currentYm;
    let max = currentYm;
    for (const n of notes) {
      if (n.deletedAt) continue;
      const d = new Date(n.createdAt);
      const k = monthKey(d.getFullYear(), d.getMonth() + 1);
      if (k < min) min = k;
      if (k > max) max = k;
    }
    return { minYm: min, maxYm: max };
  }, [notes, currentYm]);

  const minYear = Number(minYm.slice(0, 4));
  const maxYear = Number(maxYm.slice(0, 4));
  const pickYear = (target: number) => {
    if (target < minYear || target > maxYear) return;
    const month = latestActiveMonth(notes, target) ?? (target === currentYear ? currentMonth : 12);
    setYm(monthKey(target, month));
  };

  const yearCount = buckets.reduce((sum, b) => sum + b.count, 0);
  const yearChars = buckets.reduce((sum, b) => sum + b.chars, 0);
  const today = useMemo(() => {
    const d = new Date(now);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, [now]);
  const detailMax = Math.max(1, detail.maxDayCount);
  const maxDay = detail.days.find((d) => d.count === detail.maxDayCount && d.count > 0)?.day ?? 0;

  return (
    <section className="panel stats-journey" aria-label={COPY.statsMonthly}>
      <div className="stats-panel-head">
        <h2 className="stats-section-title">{COPY.statsMonthly}</h2>
        <div className="stats-panel-controls">
          {ym !== currentYm && (
            <button type="button" className="stats-back-current" onClick={() => setYm(currentYm)}>
              {COPY.statsBackCurrent}
            </button>
          )}
          <div className="stats-year-stepper" role="group" aria-label={COPY.statsMonthly}>
            <button
              type="button"
              className="icon-btn stats-step-btn"
              aria-label={COPY.statsYearPrev}
              disabled={year <= minYear}
              onClick={() => pickYear(year - 1)}
            >
              ‹
            </button>
            <span className="stats-year-label font-display tabular">{statsYearLabel(year)}</span>
            <button
              type="button"
              className="icon-btn stats-step-btn"
              aria-label={COPY.statsYearNext}
              disabled={year >= maxYear}
              onClick={() => pickYear(year + 1)}
            >
              ›
            </button>
          </div>
          <div className="seg" role="group" aria-label={COPY.statsTrendLabel}>
            <button type="button" className="seg-btn" aria-pressed={metric === 'count'} onClick={() => setMetric('count')}>
              {COPY.statsMetricCount}
            </button>
            <button type="button" className="seg-btn" aria-pressed={metric === 'chars'} onClick={() => setMetric('chars')}>
              {COPY.statsMetricChars}
            </button>
          </div>
        </div>
      </div>

      <div className="stats-panel-subline">
        <p className="stats-panel-meta tabular">{statsYearTotal(yearCount, yearChars)}</p>
        <p className="stats-chart-hint">{COPY.statsTrendHint}</p>
      </div>
      <StatsTrendChart year={year} buckets={buckets} metric={metric} selectedKey={ym} onSelect={setYm} />

      <section className="stats-month-sub" aria-label={COPY.statsMonthTitle}>
        <div className="stats-panel-head">
          <h3 className="stats-section-title">{COPY.statsMonthTitle}</h3>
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
    </section>
  );
}
