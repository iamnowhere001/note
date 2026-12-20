import { useMemo, useState } from 'react';
import type { LocalNote } from '@note/sync';
import { COPY, tagCountSummary, tagSelfEmpty } from '../design/copy.ts';
import { Composer } from '../components/Composer.tsx';
import { IconArchive, IconArrowLeft, IconEdit } from '../components/Icon.tsx';
import { MemoList } from '../components/MemoList.tsx';
import type { TagCandidate } from '../domain/tags/tagCompletion.ts';
import type { NoteActions } from '../types.ts';
import { appendTagIfMissing, filterByTag, groupByDay, splitPinned, type TagNode } from '../domain/notes/view.ts';

interface Props extends NoteActions {
  tagKey: string;
  tagName: string;
  node: TagNode | null;
  allNotes: LocalNote[];
  now: number;
  onCreate: (content: string, attachmentIds?: string[], unlockAt?: number | null) => void;
  onError?: (message: string) => void;
  tags: TagCandidate[];
  placeholderIndex: number;
  focusTick: number;
  onOpenTag: (key: string) => void;
  onBack: () => void;
  onEditTag: () => void;
  onExportMarkdown: (includeChildren: boolean) => void;
}

export function TagView({
  tagKey,
  tagName,
  node,
  allNotes,
  now,
  onCreate,
  onError,
  tags,
  placeholderIndex,
  focusTick,
  onOpenTag,
  onBack,
  onEditTag,
  onExportMarkdown,
  onPin,
  onEdit,
  onDelete,
  onTag,
}: Props) {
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

  const scopeKind = hasChildren ? (subtree ? 'subtree' : 'self') : 'leaf';

  return (
    <div className="pb-10">
      <div className="page-head tag-head">
        <div className="page-head-main flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="page-title truncate">
            {node?.icon ? (
              <span className="tag-title-icon" aria-hidden="true">
                {node.icon}
              </span>
            ) : (
              <span className="text-[var(--accent)]">#</span>
            )}
            {tagName}
          </h1>
          <p className="page-sub tabular">{tagCountSummary(shownNotes.length, scopeKind)}</p>
        </div>
        <div className="page-head-actions">
          <button
            type="button"
            onClick={() => onExportMarkdown(subtree)}
            disabled={shownNotes.length === 0}
            title={COPY.tagExportMarkdown}
            className="btn btn-text btn-sm disabled:opacity-45"
          >
            <IconArchive size={14} />
            {COPY.tagExportMarkdown}
          </button>
          <button type="button" onClick={onEditTag} className="btn btn-text btn-sm">
            <IconEdit size={14} />
            {COPY.tagEditButton}
          </button>
          <button type="button" onClick={onBack} className="btn btn-text btn-sm">
            <IconArrowLeft size={14} />
            {COPY.back}时间线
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
                {c.icon ? (
                  <span aria-hidden="true">{c.icon}</span>
                ) : (
                  <span className="text-[var(--accent)] opacity-80">#</span>
                )}
                {c.segment}
                <span className="tabular text-[11px] text-[var(--ink-muted)]">{c.totalCount}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="mt-5">
        <Composer
          onSubmit={(content, attachmentIds, unlockAt) => onCreate(appendTagIfMissing(content, tagName), attachmentIds, unlockAt)}
          onError={onError}
          placeholderIndex={placeholderIndex}
          hint={COPY.composerHint}
          tagName={tagName}
          focusTick={focusTick}
          draftKey={`tag:${tagKey}`}
          tags={tags}
        />
      </div>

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
