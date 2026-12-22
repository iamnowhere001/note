/** 漫步足迹：桌面竖轨 / 移动端横向条共用一份列表，点按回看并截断后续（M41-01） */
import { COPY } from '../../design/copy.ts';
import { walkTrailDate, walkTrailLink, walkTrailNodeLabel } from '../../design/walkCopy.ts';
import type { NoteView } from '../../domain/notes/view.ts';
import type { WalkStep } from '../../domain/walk/walk.ts';

interface Props {
  trail: readonly WalkStep[];
  poolById: ReadonlyMap<string, NoteView>;
  now: number;
  onJump: (index: number) => void;
  variant: 'rail' | 'strip';
}

export function WalkTrail({ trail, poolById, now, onJump, variant }: Props) {
  if (trail.length === 0) return null;
  return (
    <nav className={`walk-trail-nav walk-trail-${variant}`} aria-label={COPY.walkTrailLabel}>
      <ol className="walk-trail">
        {trail.map((step, i) => {
          const note = poolById.get(step.noteId);
          if (!note) return null;
          const isCurrent = i === trail.length - 1;
          const date = walkTrailDate(note.createdAt, now);
          const next = trail[i + 1];
          return (
            <li key={`${step.noteId}-${i}`} className={`walk-trail-item${isCurrent ? ' is-current' : ''}`}>
              <button
                type="button"
                className="walk-trail-node"
                onClick={() => onJump(i)}
                disabled={isCurrent}
                aria-current={isCurrent ? 'step' : undefined}
                aria-label={walkTrailNodeLabel(i + 1, date, isCurrent)}
                title={isCurrent ? undefined : COPY.walkSummaryResume}
              >
                <span className="walk-trail-dot" aria-hidden="true" />
                <span className="walk-trail-index tabular" aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </span>{' '}
                <span className="walk-trail-date tabular" aria-hidden="true">
                  {date}
                </span>
              </button>
              {next ? (
                <span className="walk-trail-link tabular" aria-hidden="true">
                  {walkTrailLink(next.via, next.score)}
                </span>
              ) : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}