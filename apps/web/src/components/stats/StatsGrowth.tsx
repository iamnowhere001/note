/** 记录统计 · 成长台阶：从首屏工作台移到指标之后，作为安静的累计天数刻度。 */
import type { CSSProperties } from 'react';
import { COPY } from '../../design/copy.ts';
import { statsGrowthMilestone, statsGrowthStepAria, statsGrowthSummary } from '../../design/statsCopy.ts';
import { growthLadder } from '../../domain/notes/statsInsights.ts';

/** 台阶柱高随阶数递增：与 styles/stats.css 共用同一组像素值 */
const STEP_BASE = 30;
const STEP_DELTA = 12;

function stepHeight(index: number): number {
  return STEP_BASE + index * STEP_DELTA;
}

export function StatsGrowth({ days }: { days: number }) {
  const ladder = growthLadder(days);

  return (
    <section className="panel panel-pad mt-4 stats-growth" aria-label={COPY.statsGrowthTitle}>
      <div className="stats-growth-head">
        <h2 className="stats-growth-title">{COPY.statsGrowthTitle}</h2>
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
    </section>
  );
}
