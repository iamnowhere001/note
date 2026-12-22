/** 漫步小结（收步）：步数、最远天数、途经标签与走过的卡片，可点按从某一步继续走（M41-01） */
import { COPY } from '../../design/copy.ts';
import { walkSummaryLine } from '../../design/walkCopy.ts';
import { formatCardTime, type NoteView } from '../../domain/notes/view.ts';
import { walkSnippet, type WalkStep, type WalkSummary } from '../../domain/walk/walk.ts';
import { IconCompass } from '../Icon.tsx';

interface Props {
  trail: readonly WalkStep[];
  poolById: ReadonlyMap<string, NoteView>;
  summary: WalkSummary;
  onResume: (index: number) => void;
  onAgain: () => void;
  onBack: () => void;
  onTag: (name: string) => void;
}

const SUMMARY_TAG_LIMIT = 8;

export function WalkSummary({ trail, poolById, summary, onResume, onAgain, onBack, onTag }: Props) {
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
              aria-label={`${COPY.walkSummaryResume}：${walkSnippet(note.content, 24) || COPY.walkImageOnly}`}
            >
              <span className="walk-summary-item-index tabular" aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </span>
              <span className="walk-summary-item-snippet">{walkSnippet(note.content) || COPY.walkImageOnly}</span>
              <span className="walk-summary-item-date tabular" aria-hidden="true">
                {formatCardTime(note.createdAt)}
              </span>
            </button>
          </li>
        ))}
      </ol>

      <div className="walk-summary-actions">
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