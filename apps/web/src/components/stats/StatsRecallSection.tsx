/** 回看分区（R9）：从本机回看事件账本聚合本周 / 本月的回看量，只读本机、不上报。 */
import { useMemo } from 'react';
import { COPY } from '../../design/copy.ts';
import {
  buildRecallReport,
  isRecallSliceEmpty,
  type RecallSlice,
} from '../../domain/recall/recallReport.ts';
import { readRecallEvents } from '../../domain/recall/events.ts';

interface Props {
  now: number;
}

function figures(slice: RecallSlice): Array<{ key: string; label: string; value: number }> {
  return [
    { key: 'days', label: COPY.statsRecallDays, value: slice.reviewDays },
    { key: 'notes', label: COPY.statsRecallNotes, value: slice.reviewedNotes },
    { key: 'replies', label: COPY.statsRecallReplies, value: slice.replies },
    { key: 'steps', label: COPY.statsRecallSteps, value: slice.walkSteps },
    { key: 'practices', label: COPY.statsRecallPractices, value: slice.practices },
  ];
}

export function StatsRecallSection({ now }: Props) {
  const report = useMemo(() => buildRecallReport(readRecallEvents(), now), [now]);
  const empty = isRecallSliceEmpty(report.month) && isRecallSliceEmpty(report.week);
  return (
    <section className="panel stats-recall-panel" aria-label={COPY.statsRecallTitle}>
      <div className="stats-panel-head !mb-0">
        <h2 className="stats-section-title">{COPY.statsRecallTitle}</h2>
        <p className="stats-rhythm-meta !mt-0">{COPY.statsRecallHint}</p>
      </div>
      {empty ? (
        <p className="stats-recall-empty">{COPY.statsRecallEmpty}</p>
      ) : (
        <div className="stats-recall-grid">
          <div className="stats-recall-col">
            <h3 className="stats-subhead">{COPY.statsRecallWeek}</h3>
            <dl className="stats-recall-figures">
              {figures(report.week).map((f) => (
                <div key={f.key} className="stats-recall-figure">
                  <dt>{f.label}</dt>
                  <dd className="tabular">{f.value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="stats-recall-col">
            <h3 className="stats-subhead">{COPY.statsRecallMonth}</h3>
            <dl className="stats-recall-figures">
              {figures(report.month).map((f) => (
                <div key={f.key} className="stats-recall-figure">
                  <dt>{f.label}</dt>
                  <dd className="tabular">{f.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}
    </section>
  );
}
