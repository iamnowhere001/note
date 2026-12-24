/** 记录节律面板：一周 × 24 小时热力矩阵为主视觉，下方并排小时剖面与星期剖面。 */
import { COPY, statsHourPeak, statsHourTip, statsRhythmHeadline, statsWeekdayPeak, statsWeekdayTip } from '../../design/copy.ts';
import { statsRhythmText } from '../../design/statsCopy.ts';
import { weekdayShort } from '../../design/viewLazyCopy.ts';
import { peakIndex } from '../../domain/notes/stats.ts';
import type { RhythmProfile } from '../../domain/notes/statsInsights.ts';
import { StatsRhythmHeat } from './StatsRhythmHeat.tsx';

interface Props {
  hours: number[];
  weekdays: number[];
  matrix: number[][];
  rhythm: RhythmProfile;
}

export function StatsRhythmPanel({ hours, weekdays, matrix, rhythm }: Props) {
  const peakHour = peakIndex(hours);
  const peakWeekday = peakIndex(weekdays);
  const maxHour = Math.max(1, ...hours);
  const maxWeekday = Math.max(1, ...weekdays);
  const sharePct = Math.round(rhythm.peakPeriodShare * 100);
  const summary =
    rhythm.peakPeriod !== null
      ? statsRhythmText(rhythm.peakPeriod, sharePct, peakWeekday >= 0 ? weekdayShort(peakWeekday) : null, rhythm.peakWeekdayCount)
      : statsRhythmHeadline(rhythm.peakHour, rhythm.peakHourCount);
  const hourSummary = peakHour >= 0 ? statsHourPeak(peakHour, hours[peakHour] ?? 0) : COPY.statsPeakEmpty;
  const weekSummary =
    peakWeekday >= 0 ? statsWeekdayPeak(weekdayShort(peakWeekday), weekdays[peakWeekday] ?? 0) : COPY.statsPeakEmpty;

  return (
    <section className="panel stats-rhythm-panel" aria-label={COPY.statsRhythm}>
      <div className="stats-panel-head !mb-2">
        <h2 className="stats-section-title">{COPY.statsRhythm}</h2>
      </div>
      <p className="stats-lead-line">{summary}</p>
      <div className="stats-subblock-head">
        <h3 className="stats-subhead">{COPY.statsRhythmHeatTitle}</h3>
        <p className="stats-rhythm-meta">{COPY.statsRhythmHeatHint}</p>
      </div>
      <StatsRhythmHeat matrix={matrix} />

      <div className="stats-rhythm-grid">
        <div>
          <div className="stats-subblock-head">
            <h3 className="stats-subhead">{COPY.statsHourSummary}</h3>
            <p className="stats-rhythm-meta tabular">
              {peakHour >= 0 ? statsHourPeak(peakHour, hours[peakHour] ?? 0) : COPY.statsPeakEmpty}
            </p>
          </div>
          <div className="stats-hour-chart" role="img" aria-label={hourSummary}>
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
          <div className="stats-subblock-head">
            <h3 className="stats-subhead">{COPY.statsWeekdaySummary}</h3>
            <p className="stats-rhythm-meta tabular">{weekSummary}</p>
          </div>
          <div className="stats-week-grid" role="img" aria-label={weekSummary}>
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
  );
}
