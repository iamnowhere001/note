import { useEffect, useMemo, useRef, useState } from 'react';
import type { LocalNote } from '@note/sync';
import { COPY, tagSelectHeader, tagSelfEmpty } from '../design/copy.ts';
import { BatchTagDialog } from '../components/BatchTagDialog.tsx';
import { Composer } from '../components/Composer.tsx';
import { ComposerDock } from '../components/ComposerDock.tsx';
import { MemoList } from '../components/MemoList.tsx';
import { IconCheck, IconCopy, IconTag, IconTrash } from '../components/Icon.tsx';
import type { TagCandidate } from '../domain/tags/tagCompletion.ts';
import {
  filterNotesBySource,
  groupNotesBySort,
  splitPinnedBySort,
  type TagViewPrefs,
} from '../domain/tags/tagView.ts';
import { richToPlain } from '../domain/rich/richText.ts';
import type { MentionTarget } from '../domain/rich/mention.ts';
import type { NoteActions } from '../types.ts';
import { appendTagIfMissing, type TagNode } from '../domain/notes/view.ts';

interface Props extends NoteActions {
  tagKey: string;
  tagName: string;
  node: TagNode | null;
  allNotes: LocalNote[];
  now: number;
  prefs: TagViewPrefs;
  multiSelect: boolean;
  onMultiSelectChange: (on: boolean) => void;
  onAddTagMany: (ids: string[], tagName: string) => void;
  onDeleteMany: (ids: string[]) => void;
  onCreate: (content: string, attachmentIds?: string[], unlockAt?: number | null) => void;
  onError?: (message: string) => void;
  tags: TagCandidate[];
  mentionNotes?: MentionTarget[];
  placeholderIndex: number;
  focusTick: number;
  onOpenTag: (key: string) => void;
  /** 定位目标：从搜索结果等深链进入标签页时直接渲染到该卡片 */
  focusId?: string | null;
}

export function TagView({
  tagKey,
  tagName,
  node,
  allNotes,
  now,
  prefs,
  multiSelect,
  onMultiSelectChange,
  onAddTagMany,
  onDeleteMany,
  onCreate,
  onError,
  tags,
  mentionNotes,
  placeholderIndex,
  focusTick,
  onOpenTag,
  focusId = null,
  onPin,
  onEdit,
  onDelete,
  onTag,
  canCopyLink,
}: Props) {
  const [composerTag, setComposerTag] = useState(tagName);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [tagDialogOpen, setTagDialogOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<number | null>(null);

  useEffect(() => {
    setComposerTag(tagName);
  }, [tagName]);

  useEffect(() => {
    if (!multiSelect) {
      setSelected(new Set());
      setTagDialogOpen(false);
    }
  }, [multiSelect]);

  useEffect(() => {
    setCopied(false);
  }, [selected.size, multiSelect]);

  useEffect(
    () => () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (!multiSelect) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[role="dialog"]')) {
        onMultiSelectChange(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [multiSelect, onMultiSelectChange]);

  const children = node?.children ?? [];
  const hasChildren = children.length > 0;
  const source = hasChildren ? prefs.source : 'all';

  const shownNotes = useMemo(() => filterNotesBySource(allNotes, tagKey, source), [allNotes, tagKey, source]);
  const { pinned, timeline } = useMemo(() => splitPinnedBySort(shownNotes, prefs.sort), [shownNotes, prefs.sort]);
  const groups = useMemo(() => groupNotesBySort(timeline, now, prefs.sort), [timeline, now, prefs.sort]);

  const listedIds = useMemo(() => [...pinned, ...timeline].map((n) => n.id), [pinned, timeline]);
  const selectedIds = useMemo(() => listedIds.filter((id) => selected.has(id)), [listedIds, selected]);
  const allSelected = listedIds.length > 0 && selectedIds.length === listedIds.length;

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    setSelected(allSelected ? new Set() : new Set(listedIds));
  };

  const copySelected = async () => {
    if (selectedIds.length === 0) return;
    const byId = new Map(allNotes.map((n) => [n.id, n] as const));
    const text = selectedIds
      .map((id) => byId.get(id))
      .filter((n): n is LocalNote => n !== undefined)
      .map((n) => richToPlain(n.content).trim())
      .filter((s) => s.length > 0)
      .join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 1400);
    } catch {
      onError?.(COPY.tagSelectCopyFailed);
    }
  };

  const deleteSelected = () => {
    if (selectedIds.length === 0) return;
    onDeleteMany(selectedIds);
    setSelected(new Set());
    onMultiSelectChange(false);
  };

  const emptyText =
    hasChildren && source === 'self' && shownNotes.length === 0 && (node?.selfCount ?? 0) === 0
      ? tagSelfEmpty(Math.max(0, (node?.totalCount ?? 0) - (node?.selfCount ?? 0)))
      : COPY.tagEmpty;

  const hasSelection = selectedIds.length > 0;

  return (
    <div className={multiSelect ? 'pb-28' : 'pb-10'}>
      {multiSelect ? (
        <div className="tag-select-head">
          <p className="tag-select-title tabular" aria-live="polite">
            {tagSelectHeader(selectedIds.length)}
          </p>
          <div className="tag-select-head-actions">
            <button type="button" className="tag-select-link" onClick={toggleAll} disabled={listedIds.length === 0}>
              {allSelected ? COPY.tagSelectNone : COPY.tagSelectAll}
            </button>
            <button type="button" className="tag-select-done" onClick={() => onMultiSelectChange(false)}>
              {COPY.tagSelectDone}
            </button>
          </div>
        </div>
      ) : (
        <>
          {hasChildren && (
            <section aria-label={COPY.tagSubtabs} className="mt-4">
              <div className="flex items-center justify-between gap-2">
                <div className="side-label !px-0">{COPY.tagSubtabs}</div>
                <span className="text-[11.5px] text-[var(--ink-muted)]">
                  {source === 'self' ? COPY.tagSourceSelf : source === 'children' ? COPY.tagSourceChildren : COPY.tagSourceAll}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {children.map((c) => (
                  <button key={c.key} type="button" onClick={() => onOpenTag(c.key)} title={`#${c.name}`} className="tag-chip">
                    {c.icon ? <span aria-hidden="true">{c.icon}</span> : <span className="text-[var(--accent)] opacity-80">#</span>}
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
              tagName={composerTag}
              onTagChange={setComposerTag}
              focusTick={focusTick}
              draftKey={`tag:${tagKey}`}
              tags={tags}
              mentionNotes={mentionNotes}
            />
          </ComposerDock>
        </>
      )}

      {shownNotes.length === 0 ? (
        <p className="empty-state">{emptyText}</p>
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
          selecting={multiSelect}
          selectedIds={selected}
          onToggleSelect={toggleSelect}
        />
      )}

      {multiSelect && (
        <div className="tag-select-bar" role="toolbar" aria-label={COPY.tagPageMultiSelect}>
          <button
            type="button"
            className="tag-select-act"
            onClick={() => setTagDialogOpen(true)}
            disabled={!hasSelection}
          >
            <IconTag size={20} />
            <span>{COPY.composerTagAdd}</span>
          </button>
          <button type="button" className="tag-select-act" onClick={() => void copySelected()} disabled={!hasSelection}>
            {copied ? <IconCheck size={20} /> : <IconCopy size={20} />}
            <span>{copied ? COPY.copied : COPY.tagSelectCopy}</span>
          </button>
          <button type="button" className="tag-select-act is-danger" onClick={deleteSelected} disabled={!hasSelection}>
            <IconTrash size={20} />
            <span>{COPY.tagSelectDelete}</span>
          </button>
        </div>
      )}

      {tagDialogOpen && <BatchTagDialog count={selectedIds.length} tags={tags} onClose={() => setTagDialogOpen(false)} onSubmit={(name) => onAddTagMany(selectedIds, name)} />}
    </div>
  );
}