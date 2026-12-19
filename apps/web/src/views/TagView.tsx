import { useMemo, useState } from 'react';
import type { LocalNote } from '@note/sync';
import { COPY, tagComposerHint, tagCountSummary, tagSelfEmpty } from '../copy.ts';
import { Composer } from '../components/Composer.tsx';
import { IconArrowLeft, IconEdit } from '../components/Icon.tsx';
import { MemoList } from '../components/MemoList.tsx';
import type { TagCandidate } from '../tagCompletion.ts';
import type { NoteActions } from '../types.ts';
import { appendTagIfMissing, filterByTag, groupByDay, splitPinned, tagAncestors, type TagNode } from '../view.ts';

interface Props extends NoteActions {
  tagKey: string;
  tagName: string;
  node: TagNode | null;
  allNotes: LocalNote[];
  now: number;
  onCreate: (content: string, attachmentIds?: string[]) => void;
  onError?: (message: string) => void;
  tags: TagCandidate[];
  placeholderIndex: number;
  focusTick: number;
  onOpenTag: (key: string) => void;
  onBack: () => void;
  onEditTag: () => void;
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

  const chain = useMemo(() => tagAncestors(tagKey), [tagKey]);
  const nameSegs = tagName.split('/');
  const scopeKind = hasChildren ? (subtree ? 'subtree' : 'self') : 'leaf';

  return (
    <div className="pb-10">
      <div className="page-head">
        <div className="page-head-main">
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
          onSubmit={(content, attachmentIds) => onCreate(appendTagIfMissing(content, tagName), attachmentIds)}
          onError={onError}
          placeholderIndex={placeholderIndex}
          hint={tagComposerHint(tagName)}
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
