import { useMemo } from 'react';
import type { LocalNote } from '@note/sync';
import { COPY } from '../design/copy.ts';
import { BatchTagDialog } from '../components/tags/BatchTagDialog.tsx';
import { Composer } from '../components/notes/Composer.tsx';
import { ComposerDock } from '../components/notes/ComposerDock.tsx';
import { MemoList } from '../components/notes/MemoList.tsx';
import { NoteSelectBar, NoteSelectHead } from '../components/notes/NoteSelect.tsx';
import type { TagCandidate } from '../domain/tags/tagCompletion.ts';
import { filterTagNotes, groupNotesBySort, splitPinnedBySort, type TagViewPrefs } from '../domain/tags/tagView.ts';
import type { MentionTarget } from '../domain/rich/mention.ts';
import type { NoteActions } from '../types.ts';
import type { TagNode } from '../domain/notes/view.ts';
import { useNoteMultiSelect } from '../hooks/useNoteMultiSelect.ts';
import { useBackHandler } from '../app/useBackHandler.ts';
import { BACK_PRIORITY } from '../app/backStack.ts';
import { isAndroidShell } from '../app/runtime.ts';
import { haptic } from '../app/haptics.ts';
import { MobileComposer } from '../components/composer/MobileComposer.tsx';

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
  /** 定位目标：从搜索结果等深链进入标签页时直接渲染到该笔记 */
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
  const children = node?.children ?? [];
  const hasChildren = children.length > 0;

  const shownNotes = useMemo(() => filterTagNotes(allNotes, tagKey), [allNotes, tagKey]);
  const { pinned, timeline } = useMemo(() => splitPinnedBySort(shownNotes, prefs.sort), [shownNotes, prefs.sort]);
  const groups = useMemo(() => groupNotesBySort(timeline, now, prefs.sort), [timeline, now, prefs.sort]);

  const listed = useMemo(() => [...pinned, ...timeline], [pinned, timeline]);
  const select = useNoteMultiSelect({
    notes: listed,
    multiSelect,
    onMultiSelectChange,
    onAddTagMany,
    onDeleteMany,
    onCopyFailure: onError,
  });
  const androidShell = isAndroidShell();
  // Android 返回键：多选态先退出多选
  useBackHandler('multi-select', BACK_PRIORITY.edit, multiSelect, () => onMultiSelectChange(false));
  const handleLongPress =
    androidShell && !multiSelect
      ? (id: string) => {
          haptic('impact');
          onMultiSelectChange(true);
          select.toggleSelect(id);
        }
      : undefined;

  return (
    <div className="feed-view">
      {multiSelect ? (
        <NoteSelectHead
          count={select.selectedIds.length}
          allSelected={select.allSelected}
          hasNotes={select.listedCount > 0}
          onToggleAll={select.toggleAll}
          onDone={() => onMultiSelectChange(false)}
        />
      ) : (
        <>
          {hasChildren && (
            <section aria-label={COPY.tagSubtabs} className="mt-4 shrink-0">
              <div className="side-label !px-0">{COPY.tagSubtabs}</div>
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

          {!androidShell && (
            <ComposerDock className="composer-dock-tag">
              <Composer
                key={tagKey}
                onSubmit={onCreate}
                onError={onError}
                placeholderIndex={placeholderIndex}
                defaultTag={tagName}
                focusTick={focusTick}
                draftKey={`tag:${tagKey}`}
                tags={tags}
                mentionNotes={mentionNotes}
              />
            </ComposerDock>
          )}
        </>
      )}

      <div className="feed-scroll" data-feed-scroll>
        {shownNotes.length === 0 ? (
          <p className="empty-state">{COPY.tagEmpty}</p>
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
            selectedIds={select.selected}
            onToggleSelect={select.toggleSelect}
            onLongPress={handleLongPress}
          />
        )}
      </div>

      {!multiSelect && androidShell && (
        <MobileComposer
          draftKey={`tag:${tagKey}`}
          defaultTag={tagName}
          onSubmit={onCreate}
          onError={onError}
          placeholderIndex={placeholderIndex}
          tags={tags}
          mentionNotes={mentionNotes}
        />
      )}

      {multiSelect && (
        <NoteSelectBar
          hasSelection={select.hasSelection}
          copied={select.copied}
          onTag={select.openTagDialog}
          onCopy={() => void select.copySelected()}
          onDelete={select.deleteSelected}
        />
      )}

      {select.tagDialogOpen && (
        <BatchTagDialog
          count={select.selectedIds.length}
          tags={tags}
          onClose={select.closeTagDialog}
          onSubmit={select.submitTag}
        />
      )}
    </div>
  );
}
