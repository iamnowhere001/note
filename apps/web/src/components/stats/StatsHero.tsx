/** 记录统计页头图：今日落笔 + 今日一问的单栏叙事，成长台阶另起一块。 */
import { COPY, statsDateLabel, statsDaysHint } from '../../design/copy.ts';
import { statsDailyQuestion, statsTodayBody, statsTodayHeadline } from '../../design/statsCopy.ts';
import { dateKey } from '../../domain/notes/view.ts';

interface Props {
  streak: number;
  firstDate: string | null;
  todayNotes: number;
  now: number;
  onWrite?: () => void;
}

export function StatsHero({ streak, firstDate, todayNotes, now, onWrite }: Props) {
  const today = statsDateLabel(dateKey(now), now);

  return (
    <section className="stats-hero panel" aria-label={COPY.statsKicker}>
      <div className="stats-hero-copy">
        <div className="stats-hero-top">
          <span className="eyebrow stats-hero-kicker">
            {COPY.statsKicker} · {today}
          </span>
          <span className="stats-hero-meta tabular">{statsDaysHint(firstDate, now)}</span>
        </div>
        <h2 className="stats-hero-title">{statsTodayHeadline(todayNotes)}</h2>
        <p className="stats-hero-body">{statsTodayBody(todayNotes, streak)}</p>
        <div className="stats-question">
          <span className="stats-question-kicker">{COPY.statsQuestionKicker}</span>
          <p className="stats-question-text">{statsDailyQuestion(now)}</p>
        </div>
        {onWrite && (
          <div className="stats-hero-actions">
            <button type="button" className="btn btn-primary btn-sm" onClick={onWrite}>
              {COPY.statsTodayAction}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
