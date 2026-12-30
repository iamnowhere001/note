/** 记录统计 · 成长里程碑轴：横向节点与连线替代高低柱，游标落在下一阶的真实进度处。 */
import type { CSSProperties } from 'react';
import { COPY } from '../../design/copy.ts';
import { statsGrowthMilestone, statsGrowthStepAria, statsGrowthSummary } from '../../design/statsCopy.ts';
import { growthLadder } from '../../domain/notes/statsInsights.ts';

export function StatsGrowth({ days }: { days: number }) {
  const ladder = growthLadder(days);
  const lastIndex = ladder.steps.length - 1;
  const activeIndex = Math.max(0, ladder.reached);
  const nextIndex = Math.min(lastIndex, activeIndex + 1);
  // 节点按 0%…100% 等距定位（首尾由容器左右内边距留白），游标在当前→下一阶区间内按 progress 插值
  const segProgress = ladder.nextDays === null ? 1 : ladder.steps[nextIndex]!.progress;
  const markerPct =
    ladder.reached < 0
      ? (ladder.steps[0]!.progress / lastIndex) * 100
      : ((activeIndex + segProgress) / lastIndex) * 100;
  const clampedPct = Math.min(100, Math.max(0, markerPct));

  return (
    <details className="stats-growth">
      <summary className="stats-growth-head">
        <span className="stats-growth-head-text">
          <span className="stats-growth-title">{COPY.statsGrowthTitle}</span>
          <span className="stats-growth-summary tabular">
            {statsGrowthSummary(days, ladder.nextDays, ladder.remaining)}
          </span>
        </span>
        <span className="stats-growth-caret" aria-hidden="true" />
      </summary>
      <div className="stats-ladder-wrap">
        <div className="stats-ladder-rail" aria-hidden="true">
          <span className="stats-ladder-rail-fill" style={{ width: `${clampedPct}%` }} />
        </div>
        <ol className="stats-ladder" aria-label={COPY.statsGrowthTitle}>
          {ladder.steps.map((step, index) => {
            const state = step.achieved ? 'done' : step.days === ladder.nextDays ? 'next' : 'todo';
            return (
              <li
                key={step.days}
                className={`stats-ladder-step is-${state}${step.current ? ' is-current' : ''}`}
                style={{ '--ladder-pos': `${(index / lastIndex) * 100}%` } as CSSProperties}
                aria-label={statsGrowthStepAria(step.days, state, ladder.remaining)}
              >
                <span className="stats-ladder-dot" aria-hidden="true" />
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
        {days > 0 && ladder.nextDays !== null && (
          <span className="stats-ladder-marker" style={{ left: `${clampedPct}%` }} aria-hidden="true">
            <span className="stats-ladder-marker-pill tabular">{days.toLocaleString('zh-CN')}</span>
          </span>
        )}
      </div>
    </details>
  );
}
