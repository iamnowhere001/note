import { useMemo, useState } from 'react';
import type { LocalNote } from '@note/sync';
import { COPY, tagCountSummary, tagRenamePreview, tagSelfEmpty } from '../copy.ts';
import { MemoList } from '../components/MemoList.tsx';
import { planTagRename, type TagRenamePlan } from '../tagRename.ts';
import type { NoteActions } from '../types.ts';
import { filterByTag, groupByDay, splitPinned, tagAncestors, type TagNode } from '../view.ts';

interface Props extends NoteActions {
  tagKey: string;
  tagName: string;
  node: TagNode | null;
  allNotes: LocalNote[];
  now: number;
  onOpenTag: (key: string) => void;
  onBack: () => void;
  onApplyRename: (plan: TagRenamePlan) => void;
}

const ERR_TEXT = {
  empty: COPY.tagRenameInvalid,
  invalid: COPY.tagRenameInvalid,
  same: COPY.tagRenameSame,
} as const;

export function TagView({
  tagKey,
  tagName,
  node,
  allNotes,
  now,
  onOpenTag,
  onBack,
  onApplyRename,
  onPin,
  onEdit,
  onDelete,
  onTag,
}: Props) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState('');
  const [scope, setScope] = useState<'subtree' | 'self'>('subtree');

  const children = node?.children ?? [];
  const hasChildren = children.length > 0;
  const subtree = hasChildren && scope === 'subtree';

  const shownNotes = useMemo(
    () => filterByTag(allNotes, subtree ? `${tagKey}/*` : tagKey),
    [allNotes, tagKey, subtree],
  );
  const { pinned, timeline } = useMemo(() => splitPinned(shownNotes), [shownNotes]);
  const groups = useMemo(() => groupByDay(timeline, now), [timeline, now]);

  const chain = useMemo(() => tagAncestors(tagKey), [tagKey]);
  const nameSegs = tagName.split('/');
  const scopeKind = hasChildren ? (subtree ? 'subtree' : 'self') : 'leaf';

  const result = useMemo(
    () => (target.trim().length > 0 ? planTagRename(allNotes, tagKey, target) : null),
    [allNotes, tagKey, target],
  );
  const plan = result?.ok ? result.plan : null;
  const errorText = result && !result.ok ? ERR_TEXT[result.error] : null;
  const canConfirm = plan !== null && plan.changes.length > 0;

  return (
    <div className="pb-10">
      <div className="flex flex-wrap items-end justify-between gap-3 pt-8 pb-1">
        <div className="min-w-0">
          {chain.length > 1 && (
            <nav aria-label={COPY.tagBreadcrumb} className="tag-crumbs">
              {chain.map((key, i) => (
                <span key={key} className="inline-flex items-center gap-1">
                  {i > 0 && (
                    <span aria-hidden="true" className="opacity-50">
                      /
                    </span>
                  )}
                  {i === chain.length - 1 ? (
                    <span aria-current="page">{nameSegs[i] ?? key}</span>
                  ) : (
                    <button type="button" onClick={() => onOpenTag(key)} className="tag-crumb">
                      {nameSegs[i] ?? key}
                    </button>
                  )}
                </span>
              ))}
            </nav>
          )}
          <h1 className="page-title truncate">
            <span className="text-[var(--accent)]">#</span>
            {tagName}
          </h1>
          <p className="page-sub tabular">{tagCountSummary(shownNotes.length, scopeKind)}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="btn btn-line btn-sm">
            {COPY.tagRename}
          </button>
          <button type="button" onClick={onBack} className="btn btn-text btn-sm">
            ← {COPY.back}时间线
          </button>
        </div>
      </div>

      {hasChildren && (
        <section aria-label={COPY.tagSubtabs} className="mt-4">
          <div className="flex items-center justify-between gap-2">
            <div className="side-label !px-0">{COPY.tagSubtabs}</div>
            <div className="seg" role="group" aria-label={COPY.tagScopeLabel}>
              <button
                type="button"
                className="seg-btn"
                aria-pressed={subtree}
                onClick={() => setScope('subtree')}
              >
                {COPY.tagScopeAll}
              </button>
              <button
                type="button"
                className="seg-btn"
                aria-pressed={!subtree}
                onClick={() => setScope('self')}
              >
                {COPY.tagScopeSelf}
              </button>
            </div>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {children.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => onOpenTag(c.key)}
                title={`#${c.name}`}
                className="tag-chip"
              >
                <span className="text-[var(--accent)] opacity-80">#</span>
                {c.segment}
                <span className="tabular text-[11px] text-[var(--ink-muted)]">{c.totalCount}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {open && (
        <section aria-label={COPY.tagRenameTitle} className="panel panel-pad mt-4 mb-3 flex flex-col gap-3">
          <label className="flex flex-col gap-1.5 text-[12.5px] text-[var(--ink-muted)]">
            {COPY.tagRenameTargetLabel}
            <input
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder={COPY.tagRenameTargetPlaceholder}
              aria-label={COPY.tagRenameTargetLabel}
              className="field"
            />
          </label>
          <p className="text-[12px] text-[var(--ink-muted)]">{COPY.tagRenameScopeHint}</p>
          {errorText && (
            <p className="text-[12px] text-[var(--danger)]" role="alert">
              {errorText}
            </p>
          )}
          {plan && (
            <>
              <p className="text-[13px] text-[var(--ink)]">
                {plan.changes.length === 0 ? COPY.tagRenameNoChange : tagRenamePreview(plan.changes.length, plan.mergeIntoExisting)}
              </p>
              {plan.changes.length > 0 && (
                <ul className="flex flex-col gap-1.5 text-[12px] leading-relaxed text-[var(--ink-muted)]">
                  {plan.changes.slice(0, 3).map((c) => (
                    <li key={c.id} className="line-clamp-2 rounded-[8px] bg-[var(--panel)] px-3 py-1.5">
                      {c.after}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={!canConfirm}
              onClick={() => {
                if (plan && canConfirm) onApplyRename(plan);
                setOpen(false);
                setTarget('');
              }}
              className="btn btn-primary btn-sm"
            >
              {COPY.tagRenameConfirm}
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setTarget('');
              }}
              className="btn btn-line btn-sm"
            >
              {COPY.cancel}
            </button>
          </div>
        </section>
      )}

      {shownNotes.length === 0 ? (
        <p className="empty-state">
          {hasChildren && !subtree ? tagSelfEmpty(node?.totalCount ?? 0) : COPY.tagEmpty}
        </p>
      ) : (
        <MemoList
          pinned={pinned}
          timeline={timeline}
          groups={groups}
          now={now}
          onPin={onPin}
          onEdit={onEdit}
          onDelete={onDelete}
          onTag={onTag}
        />
      )}
    </div>
  );
}
