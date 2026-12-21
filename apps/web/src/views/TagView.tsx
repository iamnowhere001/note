import { useEffect, useMemo, useState } from 'react';
import type { LocalNote } from '@note/sync';
import { COPY, tagCountSummary, tagSelfEmpty } from '../design/copy.ts';
import { Composer } from '../components/Composer.tsx';
import { ComposerDock } from '../components/ComposerDock.tsx';
import { IconArchive } from '../components/Icon.tsx';
import { MemoList } from '../components/MemoList.tsx';
import { TagMenu } from '../components/TagMenu.tsx';
import type { TagCandidate } from '../domain/tags/tagCompletion.ts';
import type { MentionTarget } from '../domain/rich/mention.ts';
import type { NoteActions, TagMenuAction } from '../types.ts';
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
  mentionNotes?: MentionTarget[];
  placeholderIndex: number;
  focusTick: number;
  onOpenTag: (key: string) => void;
  onTagAction: (key: string, action: TagMenuAction) => void;
  onExportMarkdown: (includeChildren: boolean) => void;
  /** 定位目标：从搜索结果等深链进入标签页时直接渲染到该卡片 */
  focusId?: string | null;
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
  mentionNotes,
  placeholderIndex,
  focusTick,
  onOpenTag,
  onTagAction,
  onExportMarkdown,
  focusId = null,
  onPin,
  onEdit,
  onDelete,
  onTag,
  canCopyLink,
}: Props) {
  const [scope, setScope] = useState<'subtree' | 'self'>('subtree');
  const [composerTag, setComposerTag] = useState(tagName);

  useEffect(() => {
    setComposerTag(tagName);
  }, [tagName]);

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
          {node && <TagMenu node={node} onAction={onTagAction} variant="inline" />}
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

      <ComposerDock className="composer-dock-tag">
        <Composer
          onSubmit={(content, attachmentIds, unlockAt) => {
            const next = composerTag.trim();
            onCreate(next.length > 0 ? appendTagIfMissing(content, next) : content.trim(), attachmentIds, unlockAt);
            setComposerTag(tagName);
          }}
          onError={onError}
          placeholderIndex={placeholderIndex}
          hint={COPY.composerHint}
          tagName={composerTag}
          onTagChange={setComposerTag}
          focusTick={focusTick}
          draftKey={`tag:${tagKey}`}
          tags={tags}
          mentionNotes={mentionNotes}
        />
      </ComposerDock>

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
          canCopyLink={canCopyLink}
          focusId={focusId}
        />
      )}
    </div>
  );
}
