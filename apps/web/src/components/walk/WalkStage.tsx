/** 随机漫步舞台：步法条、线索条、MemoCard、沿途一问、候选线索、死路提示与足迹轨道（M41-01） */
import { useMemo, useState } from 'react';
import { COPY } from '../../design/copy.ts';
import {
  walkClueLead,
  walkPercentLabel,
  walkStepLabel,
  walkTrailDate,
} from '../../design/walkCopy.ts';
import type { NoteView } from '../../domain/notes/view.ts';
import { readLlmGuide, localGuideLines, type GuideLine } from '../../domain/walk/guide.ts';
import {
  walkAgeDays,
  walkSnippet,
  walkPercent,
  type WalkCandidate,
  type WalkMode,
  type WalkStep,
} from '../../domain/walk/walk.ts';
import type { NoteActions } from '../../types.ts';
import { IconArrowRight, IconCompass, IconRoute, IconShuffle, IconSparkles } from '../Icon.tsx';
import { MemoCard } from '../MemoCard.tsx';
import { WalkTrail } from './WalkTrail.tsx';

export type WalkDirection = 'next' | 'prev' | 'none';

interface Props extends NoteActions {
  mode: WalkMode;
  onMode: (mode: WalkMode) => void;
  poolById: ReadonlyMap<string, NoteView>;
  trail: readonly WalkStep[];
  current: NoteView;
  candidates: readonly WalkCandidate[];
  deadEnd: boolean;
  direction: WalkDirection;
  guideOn: boolean;
  now: number;
  onCandidate: (candidate: WalkCandidate) => void;
  onNext: () => void;
  onDrift: () => void;
  onBackStep: () => void;
  onJump: (index: number) => void;
  onSummary: () => void;
  onBack: () => void;
}

/** 线索条：说明这一步是起点、随缘还是循迹，以及「为什么走到这里」 */
function ClueRibbon({ step, poolSize }: { step: WalkStep; poolSize: number }) {
  const trace = step.via === 'trace';
  const hasClue = step.sharedTags.length > 0 || step.clues.length > 0;
  const percent = step.score === null ? null : walkPercent(step.score);
  return (
    <div className={`walk-clue is-${step.via}`}>
      <span className="walk-clue-icon" aria-hidden="true">
        {trace ? <IconRoute size={14} /> : step.via === 'drift' ? <IconShuffle size={14} /> : <IconCompass size={14} />}
      </span>
      <span className="walk-clue-lead">{walkClueLead(step.via, poolSize)}</span>
      {trace ? (
        <>
          <span className="walk-clue-chips">
            {step.sharedTags.map((tag) => (
              <span key={`tag-${tag}`} className="walk-clue-tag">
                #{tag}
              </span>
            ))}
            {step.clues.length > 0 ? (
              <span className="walk-clue-term">{step.clues.slice(0, 2).join(' · ')}</span>
            ) : !hasClue ? (
              <span className="walk-clue-term">{COPY.walkNoClue}</span>
            ) : null}
          </span>
          {percent !== null ? (
            <span className="walk-clue-score">
              <span className="walk-meter" aria-hidden="true">
                <span className="walk-meter-fill" style={{ width: `${percent}%` }} />
              </span>
              <span className="tabular">{walkPercentLabel(percent)}</span>
            </span>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

/** 沿途一问：本机确定性提示；若未来大模型写入了批注缓存则优先显示并标注「大模型批注」 */
function WalkMuse({ current, prev, lastStep, now }: { current: NoteView; prev: NoteView | null; lastStep: WalkStep; now: number }) {
  const ageDays = walkAgeDays(current.createdAt, now);
  const llm = useMemo(() => readLlmGuide(current.id, current.content), [current.id, current.content]);
  const lines = useMemo<GuideLine[]>(() => {
    if (llm) return [llm];
    return localGuideLines({
      noteId: current.id,
      content: current.content,
      ageDays,
      sharedClues: lastStep.clues,
      sharedTags: lastStep.sharedTags,
      prevContent: prev ? prev.content : null,
    });
  }, [llm, current.id, current.content, ageDays, lastStep, prev]);
  const [tick, setTick] = useState(0);
  const line = lines[tick % Math.max(1, lines.length)];
  if (!line) return null;
  const isAi = line.source === 'llm';
  return (
    <aside className="walk-muse" aria-label={COPY.walkMuseLabel}>
      <span className="walk-muse-mark" aria-hidden="true">
        <IconSparkles size={13} />
      </span>
      <p className="walk-muse-text" aria-live="polite">
        {line.text}
      </p>
      <span className={`walk-muse-badge${isAi ? ' is-ai' : ''}`} title={line.model}>
        {isAi ? COPY.walkMuseAi : COPY.walkMuseLocal}
      </span>
      {lines.length > 1 ? (
        <button
          type="button"
          className="btn btn-text btn-sm walk-muse-next"
          onClick={() => setTick((value) => (value + 1) % lines.length)}
        >
          {COPY.walkMuseNext}
        </button>
      ) : null}
    </aside>
  );
}

export function WalkStage({
  mode,
  onMode,
  poolById,
  trail,
  current,
  candidates,
  deadEnd,
  direction,
  guideOn,
  now,
  onCandidate,
  onNext,
  onDrift,
  onBackStep,
  onJump,
  onSummary,
  onBack,
  ...actions
}: Props) {
  const lastStep = trail[trail.length - 1]!;
  const prevStep = trail.length > 1 ? trail[trail.length - 2]! : null;
  const prev = prevStep ? poolById.get(prevStep.noteId) ?? null : null;
  const poolSize = poolById.size;
  const stageKey = `${trail.length}:${current.id}`;
  const showNext = mode === 'drift' || (mode === 'trace' && !deadEnd);
  const canDrift = poolSize > 1;

  return (
    <div className="walk-layout">
      <aside className="walk-rail">
        <p className="walk-rail-title">{COPY.walkTrailLabel}</p>
        <WalkTrail trail={trail} poolById={poolById} now={now} onJump={onJump} variant="rail" />
      </aside>

      <div className="walk-main">
        <div className="walk-bar">
          <div className="seg walk-mode-seg" role="group" aria-label={COPY.walkModeLabel}>
            <button type="button" className="seg-btn" aria-pressed={mode === 'trace'} onClick={() => onMode('trace')}>
              <IconRoute size={13} />
              {COPY.walkModeTrace}
            </button>
            <button type="button" className="seg-btn" aria-pressed={mode === 'drift'} onClick={() => onMode('drift')}>
              <IconShuffle size={13} />
              {COPY.walkModeDrift}
            </button>
          </div>
          <span className="walk-step tabular" aria-hidden="true">
            {walkStepLabel(trail.length)}
          </span>
          <button type="button" className="btn btn-text btn-sm walk-finish-btn" onClick={onSummary}>
            {COPY.walkFinish}
          </button>
        </div>

        <div className="walk-strip">
          <WalkTrail trail={trail} poolById={poolById} now={now} onJump={onJump} variant="strip" />
        </div>

        <ClueRibbon step={lastStep} poolSize={poolSize} />

        <div key={stageKey} className={`walk-stage walk-stage-${direction}`}>
          <ul className="memo-list">
            <MemoCard note={current} now={now} {...actions} />
          </ul>
        </div>

        {guideOn ? (
          <WalkMuse key={`muse-${stageKey}`} current={current} prev={prev} lastStep={lastStep} now={now} />
        ) : null}

        {mode === 'trace' && !deadEnd && candidates.length > 0 ? (
          <section className="walk-next" aria-label={COPY.walkNextLabel}>
            <p className="walk-next-title">{COPY.walkNextTitle}</p>
            <ul className="walk-candidates">
              {candidates.map((candidate) => {
                const note = poolById.get(candidate.id);
                if (!note) return null;
                const hasClue = candidate.sharedTags.length > 0 || candidate.clues.length > 0;
                return (
                  <li key={candidate.id}>
                    <button type="button" className="walk-candidate" onClick={() => onCandidate(candidate)}>
                      <span className="walk-candidate-main">
                        <span className="walk-candidate-snippet">{walkSnippet(note.content) || COPY.walkImageOnly}</span>
                        <span className="walk-candidate-meta">
                          <span className="tabular">{walkTrailDate(note.createdAt, now)}</span>
                          {candidate.sharedTags.slice(0, 2).map((tag) => (
                            <span key={`tag-${tag}`} className="walk-clue-tag">
                              #{tag}
                            </span>
                          ))}
                          {candidate.clues.length > 0 ? (
                            <span className="walk-clue-term">{candidate.clues.slice(0, 2).join(' · ')}</span>
                          ) : !hasClue ? (
                            <span className="walk-clue-term">{COPY.walkNoClue}</span>
                          ) : null}
                        </span>
                      </span>
                      <span className="walk-candidate-score tabular">{walkPercentLabel(candidate.percent)}</span>
                      <IconArrowRight size={14} className="walk-candidate-arrow" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        {mode === 'trace' && deadEnd ? (
          <div className="walk-deadend" role="status">
            <p className="walk-deadend-title">{COPY.walkDeadEnd}</p>
            <p className="walk-deadend-hint">{poolSize <= 1 ? COPY.walkDeadEndSingle : COPY.walkDeadEndHint}</p>
            {canDrift || trail.length > 1 ? (
              <div className="walk-deadend-actions">
                {canDrift ? (
                  <button type="button" className="btn btn-primary btn-sm" onClick={onDrift}>
                    {COPY.walkDriftOne}
                  </button>
                ) : null}
                {trail.length > 1 ? (
                  <button type="button" className="btn btn-line btn-sm" onClick={onBackStep}>
                    {COPY.walkBackStep}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="walk-actions">
          {showNext ? (
            <button type="button" className="btn btn-primary walk-next-btn" onClick={onNext}>
              {COPY.randomNext}
              <IconArrowRight size={14} />
            </button>
          ) : null}
          <button type="button" className="btn btn-line" onClick={onBack}>
            {COPY.randomBack}
          </button>
        </div>
        <p className="walk-keys" aria-hidden="true">
          {COPY.walkKeysHint}
        </p>
      </div>
    </div>
  );
}