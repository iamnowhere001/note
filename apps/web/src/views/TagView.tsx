import { useMemo, useState } from 'react';
import type { LocalNote } from '@note/sync';
import { COPY, tagRenamePreview } from '../copy.ts';
import { MemoList } from '../components/MemoList.tsx';
import { planTagRename, type TagRenamePlan } from '../tagRename.ts';
import type { NoteActions } from '../types.ts';
import type { DayGroup, NoteView } from '../view.ts';

interface Props extends NoteActions {
  tagKey: string;
  tagName: string;
  allNotes: LocalNote[];
  pinned: NoteView[];
  timeline: NoteView[];
  groups: DayGroup<NoteView>[];
  shownCount: number;
  now: number;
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
  allNotes,
  pinned,
  timeline,
  groups,
  shownCount,
  now,
  onBack,
  onApplyRename,
  onPin,
  onEdit,
  onDelete,
  onTag,
}: Props) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState('');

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
          <h1 className="page-title truncate">
            <span className="text-[var(--accent)]">#</span>
            {tagName}
          </h1>
          <p className="page-sub tabular">{shownCount} 张卡片（不含子标签）</p>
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

      {shownCount === 0 ? (
        <p className="empty-state">这个标签下暂时没有卡片。</p>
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