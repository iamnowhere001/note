import { useEffect, useMemo, type ReactNode } from 'react';
import { COPY, capsulesHint, onThisDayHint, trashOnlyHome } from '../design/copy.ts';
import type { DayGroup, NoteView } from '../domain/notes/view.ts';
import type { NoteCategory } from '../domain/notes/categoryFilter.ts';
import type { TagCandidate } from '../domain/tags/tagCompletion.ts';
import { dismissFirstRunHint } from '../domain/prefs/firstRunHint.ts';
import { BatchTagDialog } from '../components/tags/BatchTagDialog.tsx';
import { MemoList } from '../components/notes/MemoList.tsx';
import { FirstRunHint } from '../components/notes/FirstRunHint.tsx';
import { NoteSelectBar, NoteSelectHead } from '../components/notes/NoteSelect.tsx';
import { IconLock } from '../components/icons/Icon.tsx';
import { useNoteMultiSelect } from '../hooks/useNoteMultiSelect.ts';

export interface HomeActions {
  onPin: (id: string) => void;
  onEdit: (id: string, content: string, attachmentIds?: string[]) => void;
  onDelete: (id: string) => void;
  onTag: (name: string) => void;
  canCopyLink?: boolean;
}

interface Props {
  /** 热力日期筛选（YYYY-MM-DD）；null 表示未筛选 */
  activeDate: string | null;
  /** 分类筛选（无标签 / 有图片 / 有链接）；null 表示全部笔记 */
  activeCategory: NoteCategory | null;
  todayKey: string;
  shownCount: number;
  pinned: NoteView[];
  timeline: NoteView[];
  groups: Array<DayGroup<NoteView>>;
  dayNow: number;
  freshId: string | null;
  focusId: string | null;
  isEmpty: boolean;
  trashedCount: number;
  visibleActiveCount: number;
  sealedCount: number;
  onThisDayTotal: number;
  composer: ReactNode;
  /** 桌边旧笺（M173-05）：输入台下方、时间线上方的一条旧卡窄笺（由 AppViewport 装配） */
  deskNote?: ReactNode;
  actions: HomeActions;
  onNavigate: (hash: string) => void;
  multiSelect: boolean;
  onMultiSelectChange: (on: boolean) => void;
  tags: TagCandidate[];
  onAddTagMany: (ids: string[], tagName: string) => void;
  onDeleteMany: (ids: string[]) => void;
}

/** 全部笔记主时间线：筛选条 + 输入台 + 时间胶囊/那年今日入口 + 空态与笔记流 */
export function HomeView({
  activeDate,
  activeCategory,
  todayKey,
  shownCount,
  pinned,
  timeline,
  groups,
  dayNow,
  freshId,
  focusId,
  isEmpty,
  trashedCount,
  visibleActiveCount,
  sealedCount,
  onThisDayTotal,
  composer,
  deskNote,
  actions,
  onNavigate,
  multiSelect,
  onMultiSelectChange,
  tags,
  onAddTagMany,
  onDeleteMany,
}: Props) {
  const listed = useMemo(() => [...pinned, ...timeline], [pinned, timeline]);
  const select = useNoteMultiSelect({
    notes: listed,
    multiSelect,
    onMultiSelectChange,
    onAddTagMany,
    onDeleteMany,
  });

  // 已经写过笔记（含同步拉回 / 老用户）：首启轻提示直接记为已关闭，之后删光笔记也不再回来
  useEffect(() => {
    if (!isEmpty) dismissFirstRunHint();
  }, [isEmpty]);

  return (
    <>
      {multiSelect && (
        <NoteSelectHead
          count={select.selectedIds.length}
          allSelected={select.allSelected}
          hasNotes={select.listedCount > 0}
          onToggleAll={select.toggleAll}
          onDone={() => onMultiSelectChange(false)}
        />
      )}
      {!multiSelect && (activeDate === null || activeDate === todayKey) && composer}
      <div className="feed-scroll" data-feed-scroll>
        {!multiSelect && activeDate === null && activeCategory === null && !isEmpty && deskNote}
        {!multiSelect && activeDate === null && isEmpty && trashedCount === 0 && <FirstRunHint />}
        {!multiSelect && activeDate === null && activeCategory === null && !isEmpty && (sealedCount > 0 || onThisDayTotal > 0) && (
          <div className="mt-3 flex flex-wrap gap-2">
            {sealedCount > 0 && (
              <button type="button" className="btn btn-line" data-view-prefetch="capsules" onClick={() => onNavigate('#/capsules')}>
                <IconLock size={14} />
                {capsulesHint(sealedCount)}
              </button>
            )}
            {onThisDayTotal > 0 && (
              <button type="button" className="btn btn-line" data-view-prefetch="onthisday" onClick={() => onNavigate('#/onthisday')}>
                {onThisDayHint(onThisDayTotal)}
              </button>
            )}
          </div>
        )}
        {activeDate !== null && shownCount === 0 ? (
          <div className="empty-state">
            <p>{COPY.dateFilterEmpty}</p>
            <p className="empty-state-hint">{COPY.dateFilterEmptyHint}</p>
            <button type="button" className="btn btn-line mt-3" onClick={() => onNavigate('#/')}>
              {COPY.dateFilterBack}
            </button>
          </div>
        ) : activeCategory !== null && shownCount === 0 ? (
          <div className="empty-state">
            <p>{COPY.categoryEmpty}</p>
            <p className="empty-state-hint">{COPY.categoryEmptyHint}</p>
            <button type="button" className="btn btn-line mt-3" onClick={() => onNavigate('#/')}>
              {COPY.categoryBack}
            </button>
          </div>
        ) : isEmpty ? (
          <div className="empty-state">
            <p>{trashedCount > 0 ? trashOnlyHome(trashedCount) : COPY.emptyFirst}</p>
            {trashedCount > 0 ? (
              <button type="button" className="btn btn-line mt-3" onClick={() => onNavigate('#/trash')}>
                {COPY.trashLink}
              </button>
            ) : (
              <>
                <p className="empty-state-hint">{COPY.emptyFirstHint}</p>
                <p className="mt-1">
                  <button type="button" className="btn btn-text btn-sm" onClick={() => onNavigate('#/settings/transfer')}>
                    {COPY.emptyImportLink}
                  </button>
                </p>
              </>
            )}
          </div>
        ) : visibleActiveCount === 0 ? (
          <p className="empty-state">{COPY.allSealedHome}</p>
        ) : (
          <MemoList
            pinned={pinned}
            timeline={timeline}
            groups={groups}
            now={dayNow}
            freshId={freshId}
            focusId={focusId}
            selecting={multiSelect}
            selectedIds={select.selected}
            onToggleSelect={select.toggleSelect}
            {...actions}
          />
        )}
      </div>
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
    </>
  );
}