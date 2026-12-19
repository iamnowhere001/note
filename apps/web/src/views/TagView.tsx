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
    <div>
      <div className="flex items-baseline justify-between gap-3 pt-6 pb-1">
        <h1 className="truncate text-[20px] font-semibold text-[var(--ink)]">
          <span className="text-[var(--accent)]">#</span>
          {tagName}
        </h1>
        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="min-h-[32px] rounded-[8px] px-2 text-[13px] text-[var(--ink-muted)] hover:bg-[var(--accent-soft)] hover:text-[var(--ink)]"
          >
            {COPY.tagRename}
          </button>
          <button type="button" onClick={onBack} className="text-[13px] text-[var(--ink-muted)] hover:text-[var(--ink)]">
            {COPY.back}时间线
          </button>
        </div>
      </div>
      <p className="tabular pb-1 text-[13px] text-[var(--ink-muted)]">{shownCount} 张卡片（不含子标签）</p>

      {open && (
        <section
          aria-label={COPY.tagRenameTitle}
          className="mb-4 flex flex-col gap-2 rounded-[12px] border border-[var(--line-strong)] bg-[var(--surface)] p-4"
        >
          <label className="flex flex-col gap-1 text-[13px] text-[var(--ink-muted)]">
            {COPY.tagRenameTargetLabel}
            <input
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder={COPY.tagRenameTargetPlaceholder}
              aria-label={COPY.tagRenameTargetLabel}
              className="min-h-[40px] w-full rounded-[10px] border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-[14px] text-[var(--ink)] outline-none"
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
                <ul className="flex flex-col gap-1 text-[12px] text-[var(--ink-muted)]">
                  {plan.changes.slice(0, 3).map((c) => (
                    <li key={c.id} className="line-clamp-2 rounded-[8px] bg-[var(--bg)] px-2 py-1">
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
              className="min-h-[36px] rounded-[10px] border border-[var(--accent)] bg-[var(--accent)] px-4 text-[13px] font-medium text-[var(--bg)] hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {COPY.tagRenameConfirm}
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setTarget('');
              }}
              className="min-h-[36px] rounded-[10px] border border-[var(--line-strong)] px-3 text-[13px] text-[var(--ink)] hover:bg-[var(--accent-soft)]"
            >
              {COPY.cancel}
            </button>
          </div>
        </section>
      )}

      {shownCount === 0 ? (
        <p className="py-10 text-[15px] text-[var(--ink-muted)]">这个标签下暂时没有卡片。</p>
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
