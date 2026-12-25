/** 漫步小结（收步）：步数、最远天数、途经标签与走过的笔记，可点按从某一步继续走（M41-01） */
import { COPY } from '../../design/copy.ts';
import { walkRecentSteps, walkSummaryLine } from '../../design/walkCopy.ts';
import { formatCardTime, type NoteView } from '../../domain/notes/view.ts';
import { walkSnippet, type WalkStep, type WalkSummary } from '../../domain/walk/walk.ts';
import type { WalkTrailRecord } from '../../domain/walk/trails.ts';
import { IconCompass } from '../icons/Icon.tsx';

interface Props {
  trail: readonly WalkStep[];
  poolById: ReadonlyMap<string, NoteView>;
  summary: WalkSummary;
  onResume: (index: number) => void;
  onAgain: () => void;
  onBack: () => void;
  onTag: (name: string) => void;
  /** 最近几程（本机留痕，R6） */
  recent: readonly WalkTrailRecord[];
  onOpenTrail: (record: WalkTrailRecord) => void;
  /** 收步写卡（R6 收尾二）：写一张 / 把这一问带回回顾；未提供时不显示入口 */
  onWrite?: () => void;
  onAsk?: () => void;
}

const SUMMARY_TAG_LIMIT = 8;

export function WalkSummary({ trail, poolById, summary, onResume, onAgain, onBack, onTag, recent, onOpenTrail, onWrite, onAsk }: Props) {
  const visited = trail.flatMap((step, index) => {
    const note = poolById.get(step.noteId);
    return note ? [{ step, note, index }] : [];
  });
  const tags = summary.tags.slice(0, SUMMARY_TAG_LIMIT);
  return (
    <section className="panel walk-summary" aria-labelledby="walk-summary-title">
      <span className="walk-summary-mark" aria-hidden="true">
        <IconCompass size={22} />
      </span>
      <p className="eyebrow walk-summary-kicker">{COPY.walkSummaryKicker}</p>
      <h2 id="walk-summary-title" className="walk-summary-title">
        {COPY.walkSummaryTitle}
      </h2>
      <p className="walk-summary-line">{walkSummaryLine(summary.steps, summary.oldestDays)}</p>

      <div className="walk-figures">
        <div className="walk-figure">
          <span className="walk-figure-value tabular">
            {summary.steps}
            <span className="walk-figure-unit">{COPY.walkFigureStepsUnit}</span>
          </span>
          <span className="walk-figure-label">{COPY.walkFigureSteps}</span>
        </div>
        <div className="walk-figure">
          <span className="walk-figure-value tabular">
            {summary.oldestDays}
            <span className="walk-figure-unit">{COPY.walkFigureOldestUnit}</span>
          </span>
          <span className="walk-figure-label">{COPY.walkFigureOldest}</span>
        </div>
        <div className="walk-figure">
          <span className="walk-figure-value tabular">
            {summary.tags.length}
            <span className="walk-figure-unit">{COPY.walkFigureTagsUnit}</span>
          </span>
          <span className="walk-figure-label">{COPY.walkFigureTags}</span>
        </div>
      </div>

      {tags.length > 0 ? (
        <div className="walk-summary-tags" role="group" aria-label={COPY.walkSummaryTagsLabel}>
          {tags.map((tag) => (
            <button key={tag.key} type="button" className="walk-tag-chip" onClick={() => onTag(tag.name)}>
              #{tag.name}
              <span className="walk-tag-chip-count tabular">{tag.count}</span>
            </button>
          ))}
        </div>
      ) : null}

      <ol className="walk-summary-list" aria-label={COPY.walkSummaryListLabel}>
        {visited.map(({ step, note, index }) => (
          <li key={`${step.noteId}-${index}`}>
            <button
              type="button"
              className="walk-summary-item"
              onClick={() => onResume(index)}
              title={COPY.walkSummaryResume}
            >
              <span className="walk-summary-item-index tabular" aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </span>
              <span className="walk-summary-item-snippet">{walkSnippet(note.content) || COPY.walkImageOnly}</span>
              <span className="walk-summary-item-date tabular" aria-hidden="true">
                {formatCardTime(note.createdAt)}
              </span>
              <span className="sr-only">{COPY.walkSummaryResume}</span>
            </button>
          </li>
        ))}
      </ol>

      {recent.length > 0 ? (
        <section className="walk-recent" aria-label={COPY.walkRecentTitle}>
          <h3 className="walk-recent-title">{COPY.walkRecentTitle}</h3>
          <ul className="walk-recent-list">
            {recent.slice(0, 5).map((rec) => {
              const first = poolById.get(rec.noteIds[0] ?? '');
              return (
                <li key={`${rec.endedAt}-${rec.noteIds[0] ?? ''}`}>
                  <button
                    type="button"
                    className="walk-recent-item"
                    onClick={() => onOpenTrail(rec)}
                    title={COPY.walkRecentOpen}
                  >
                    <span className="walk-recent-date tabular">{formatCardTime(rec.endedAt)}</span>
                    <span className="walk-recent-snippet">{first ? walkSnippet(first.content, 24) : COPY.walkRecentOpen}</span>
                    <span className="walk-recent-steps tabular">{walkRecentSteps(rec.steps)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <div className="walk-summary-actions">
        {onAsk ? (
          <button type="button" className="btn btn-line" onClick={onAsk}>
            {COPY.walkSummaryAsk}
          </button>
        ) : null}
        {onWrite ? (
          <button type="button" className="btn btn-line" onClick={onWrite}>
            {COPY.walkSummaryWrite}
          </button>
        ) : null}
        <button type="button" className="btn btn-primary" onClick={onAgain}>
          {COPY.walkAgain}
        </button>
        <button type="button" className="btn btn-line" onClick={onBack}>
          {COPY.randomBack}
        </button>
      </div>
      <p className="walk-summary-next">{COPY.walkSummaryNext}</p>
      <span className="sr-only" aria-live="polite">
        {walkSummaryLine(summary.steps, summary.oldestDays)}
      </span>
    </section>
  );
}