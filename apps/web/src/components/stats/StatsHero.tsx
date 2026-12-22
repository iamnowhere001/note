/** 记录统计页头图：今日落笔 + 今日一问 + 成长台阶（累计记录天数里程碑）。 */
import type { CSSProperties } from 'react';
import { COPY, statsDateLabel, statsDaysHint } from '../../design/copy.ts';
import {
  statsDailyQuestion,
  statsGrowthMilestone,
  statsGrowthStepAria,
  statsGrowthSummary,
  statsTodayBody,
  statsTodayHeadline,
} from '../../design/statsCopy.ts';
import { growthLadder } from '../../domain/notes/statsInsights.ts';
import { dateKey } from '../../domain/notes/view.ts';

interface Props {
  days: number;
  streak: number;
  firstDate: string | null;
  todayNotes: number;
  now: number;
  onWrite?: () => void;
}

/** 台阶柱高随阶数递增：与 styles/stats.css 共用同一组像素值 */
const STEP_BASE = 30;
const STEP_DELTA = 12;

function stepHeight(index: number): number {
  return STEP_BASE + index * STEP_DELTA;
}

export function StatsHero({ days, streak, firstDate, todayNotes, now, onWrite }: Props) {
  const ladder = growthLadder(days);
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

      <div className="stats-growth">
        <div className="stats-growth-head">
          <h3 className="stats-growth-title">{COPY.statsGrowthTitle}</h3>
          <p className="stats-growth-summary tabular">{statsGrowthSummary(days, ladder.nextDays, ladder.remaining)}</p>
        </div>
        <ol className="stats-ladder" aria-label={COPY.statsGrowthTitle}>
          {ladder.steps.map((step, index) => {
            const state = step.achieved ? 'done' : step.days === ladder.nextDays ? 'next' : 'todo';
            const height = stepHeight(index);
            const prevHeight = index === 0 ? 0 : stepHeight(index - 1);
            const fillPct = Math.round(((prevHeight + step.progress * (height - prevHeight)) / height) * 100);
            return (
              <li
                key={step.days}
                className={`stats-ladder-step is-${state}${step.current ? ' is-current' : ''}`}
                style={{ '--ladder-index': index, '--ladder-height': `${height}px` } as CSSProperties}
                aria-label={statsGrowthStepAria(step.days, state, ladder.remaining)}
              >
                <span className="stats-ladder-bar" aria-hidden="true">
                  {state === 'next' && <span className="stats-ladder-fill" style={{ height: `${fillPct}%` }} />}
                </span>
                <span className="stats-ladder-days tabular" aria-hidden="true">
                  {step.days}
                </span>
                <span className="stats-ladder-label" aria-hidden="true">
                  {statsGrowthMilestone(step.days)}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
