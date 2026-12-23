/** 本期观察：把统计数字翻译成有意义的发现与下一步提示。 */
import { COPY } from '../../design/copy.ts';
import { weekdayShort } from '../../design/viewLazyCopy.ts';
import {
  statsMonthPulseHeadline,
  statsMonthPulseText,
  statsRhythmHeadline,
  statsRhythmText,
  statsStreakHeadline,
  statsStreakText,
  statsTopTagHeadline,
  statsTopTagText,
} from '../../design/statsCopy.ts';
import type { MonthPulse, RhythmProfile, TagShare } from '../../domain/notes/statsInsights.ts';
import type { OverviewStats } from '../../domain/notes/stats.ts';

interface Props {
  overview: OverviewStats;
  pulse: MonthPulse;
  rhythm: RhythmProfile;
  topTag: TagShare | null;
  onTag: (name: string) => void;
}

export function StatsInsights({ overview, pulse, rhythm, topTag, onTag }: Props) {
  const weekdayLabel =
    rhythm.peakWeekday !== null && rhythm.peakWeekdayCount > 0 ? weekdayShort(rhythm.peakWeekday) : null;
  const rhythmSharePct = Math.round(rhythm.peakPeriodShare * 100);

  return (
    <section className="panel panel-pad mt-4 stats-insights" aria-label={COPY.statsInsightsTitle}>
      <div className="stats-insights-head">
        <h2 className="stats-section-title">{COPY.statsInsightsTitle}</h2>
        <p className="stats-insights-sub">{COPY.statsInsightsSub}</p>
      </div>
      <div className="stats-insight-grid">
        <article className="stats-insight">
          <span className="stats-insight-kicker">{COPY.statsInsightTrend}</span>
          <p className="stats-insight-headline tabular">{statsMonthPulseHeadline(pulse.currentCount)}</p>
          <p className="stats-insight-body">{statsMonthPulseText(pulse.currentCount, pulse.previousCount)}</p>
        </article>

        <article className="stats-insight">
          <span className="stats-insight-kicker">{COPY.statsInsightRhythm}</span>
          <p className="stats-insight-headline tabular">{statsRhythmHeadline(rhythm.peakHour, rhythm.peakHourCount)}</p>
          <p className="stats-insight-body">
            {statsRhythmText(rhythm.peakPeriod, rhythmSharePct, weekdayLabel, rhythm.peakWeekdayCount)}
          </p>
        </article>

        <article className="stats-insight">
          <span className="stats-insight-kicker">{COPY.statsInsightStreak}</span>
          <p className="stats-insight-headline tabular">{statsStreakHeadline(overview.currentStreak)}</p>
          <p className="stats-insight-body">{statsStreakText(overview.currentStreak, overview.longestStreak)}</p>
        </article>

        {topTag ? (
          <button type="button" className="stats-insight stats-insight-action" onClick={() => onTag(topTag.name)}>
            <span className="stats-insight-kicker">{COPY.statsInsightTheme}</span>
            <span className="stats-insight-headline stats-insight-tag tabular">{statsTopTagHeadline(topTag.name)}</span>
            <span className="stats-insight-body">{statsTopTagText(topTag.name, topTag.count, Math.round(topTag.share * 100))}</span>
          </button>
        ) : (
          <article className="stats-insight">
            <span className="stats-insight-kicker">{COPY.statsInsightTheme}</span>
            <p className="stats-insight-body">{COPY.statsInsightThemeEmpty}</p>
          </article>
        )}
      </div>
    </section>
  );
}
