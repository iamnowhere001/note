import { useLayoutEffect, useMemo, useState } from 'react';
import { COPY, conflictCreatedAt, conflictImageCount } from '../design/copy.ts';
import { BACK_TIMELINE_LABEL } from '../design/viewLazyCopy.ts';
import { IconArrowLeft, IconCopy } from '../components/icons/Icon.tsx';
import conflictsCss from '../styles/conflicts.css?inline';
import '../styles/page.css';
import {
  compareConflictLines,
  listConflicts,
  planConflictResolution,
  unionMergeContent,
  type ConflictChoice,
  type ConflictPair,
  type ConflictPatch,
  type DiffLine,
} from '../domain/notes/conflicts.ts';
import { formatCardTime, type NoteView } from '../domain/notes/view.ts';

interface Props {
  notes: NoteView[];
  onResolve: (originalId: string, copyId: string, patch: ConflictPatch) => void;
  onLocate: (id: string) => void;
  onBack: () => void;
}

interface SideProps {
  side: 'left' | 'right';
  title: string;
  hint: string;
  note: NoteView;
  lines: DiffLine[];
}

function ConflictSide({ side, title, hint, note, lines }: SideProps) {
  return (
    <article className={`conflict-side is-${side}`} aria-label={title}>
      <div className="conflict-side-head">
        <span className="conflict-side-title">{title}</span>
        <span className="conflict-side-hint">{hint}</span>
      </div>
      <div className="conflict-side-meta tabular">
        <time dateTime={new Date(note.createdAt).toISOString()}>{formatCardTime(note.createdAt)}</time>
        {note.pinned && <span className="chip">{COPY.pin}</span>}
        {note.attachmentIds.length > 0 && <span>{conflictImageCount(note.attachmentIds.length)}</span>}
      </div>
      <div className="conflict-body">
        {lines.map((line, i) =>
          line.text.length === 0 ? (
            <span key={i} className="conflict-line is-blank" aria-hidden="true" />
          ) : (
            <span key={i} className={`conflict-line${line.changed ? ' is-changed' : ''}`}>
              {line.text}
            </span>
          ),
        )}
        {note.content.length === 0 && <span className="conflict-blank">{COPY.conflictBlank}</span>}
      </div>
    </article>
  );
}

interface CardProps {
  pair: ConflictPair;
  onResolve: Props['onResolve'];
  onLocate: Props['onLocate'];
}

function ConflictCard({ pair, onResolve, onLocate }: CardProps) {
  const { original, copy } = pair;
  const diff = useMemo(
    () => compareConflictLines(original.content, copy.content),
    [original.content, copy.content],
  );
  const [merging, setMerging] = useState(false);
  const [merged, setMerged] = useState(() => unionMergeContent(original.content, copy.content));
  const [error, setError] = useState<string | null>(null);
  const mergeId = `conflict-merge-${copy.id}`;

  const resolve = (choice: ConflictChoice, text?: string) => {
    const plan = planConflictResolution(original, copy, choice, text);
    if (!plan.ok) {
      setError(plan.reason === 'empty' ? COPY.conflictMergeEmpty : COPY.conflictMergeTooLong);
      return;
    }
    setError(null);
    onResolve(original.id, copy.id, plan.patch);
  };

  return (
    <div className="panel conflict-card">
      <div className="conflict-card-head">
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip">
            <IconCopy size={11} />
            {COPY.conflictChip}
          </span>
          <span className="tabular text-[11.5px] tracking-[0.03em] text-[var(--ink-muted)]">
            {conflictCreatedAt(formatCardTime(copy.createdAt))}
          </span>
        </div>
        <button type="button" className="btn btn-text btn-sm" onClick={() => onLocate(original.id)}>
          {COPY.conflictLocate}
        </button>
      </div>

      <div className="conflict-pair">
        <ConflictSide side="left" title={COPY.conflictLeft} hint={COPY.conflictLeftHint} note={original} lines={diff.left} />
        <ConflictSide side="right" title={COPY.conflictRight} hint={COPY.conflictRightHint} note={copy} lines={diff.right} />
      </div>

      <div className="conflict-actions">
        <button type="button" className="btn btn-line btn-sm" onClick={() => resolve('left')}>
          {COPY.conflictChooseLeft}
        </button>
        <button type="button" className="btn btn-line btn-sm" onClick={() => resolve('right')}>
          {COPY.conflictChooseRight}
        </button>
        <button
          type="button"
          className="btn btn-line btn-sm"
          aria-expanded={merging}
          aria-controls={merging ? mergeId : undefined}
          onClick={() => {
            setMerging((v) => !v);
            setError(null);
          }}
        >
          {COPY.conflictMerge}
        </button>
      </div>

      {merging && (
        <div className="conflict-merge animate-in">
          <label htmlFor={mergeId} className="block text-[12.5px] font-semibold tracking-[0.04em] text-[var(--ink)]">
            {COPY.conflictMergeTitle}
          </label>
          <p className="mt-1 text-[12px] leading-relaxed text-[var(--ink-muted)]">{COPY.conflictMergeHint}</p>
          <textarea
            id={mergeId}
            value={merged}
            onChange={(e) => {
              setMerged(e.target.value);
              if (error) setError(null);
            }}
            rows={Math.min(12, Math.max(4, merged.split('\n').length))}
            aria-label={COPY.conflictMergeTitle}
            className="field memo-content mt-2 w-full resize-y"
          />
          {error && (
            <p role="alert" className="mt-1.5 text-[12px] text-[var(--danger)]">
              {error}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => resolve('merge', merged)}>
              {COPY.conflictMergeConfirm}
            </button>
            <button
              type="button"
              className="btn btn-line btn-sm"
              onClick={() => {
                setMerging(false);
                setError(null);
              }}
            >
              {COPY.conflictMergeCancel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** 冲突副本处理台（M6-06）：并排对比、选左 / 选右 / 合并保存为新版本，处理完删除副本 */
export function ConflictView({ notes, onResolve, onLocate, onBack }: Props) {
  const pairs = useMemo(() => listConflicts(notes), [notes]);
  // 冲突处理台样式只在打开时注入：不占首屏 CSS 预算（与 settings.css 同一做法）
  useLayoutEffect(() => {
    const style = document.createElement('style');
    style.dataset.conflictsCss = '';
    style.textContent = conflictsCss;
    document.head.appendChild(style);
    return () => style.remove();
  }, []);
  return (
    <div className="pb-12">
      <div className="page-head">
        <div className="page-head-main">
          <h1 className="page-title">{COPY.conflictTitle}</h1>
          <p className="page-sub max-w-[560px]">{COPY.conflictSub}</p>
        </div>
        <div className="page-head-actions">
          <button type="button" onClick={onBack} className="btn btn-text btn-sm">
            <IconArrowLeft size={14} />
            {BACK_TIMELINE_LABEL}
          </button>
        </div>
      </div>

      {pairs.length === 0 ? (
        <p className="empty-state">{COPY.conflictEmpty}</p>
      ) : (
        <div className="conflict-list animate-in">
          {pairs.map((pair) => (
            <ConflictCard key={pair.copy.id} pair={pair} onResolve={onResolve} onLocate={onLocate} />
          ))}
        </div>
      )}
    </div>
  );
}
