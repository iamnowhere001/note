import { useEffect, useMemo, useState, type ReactNode } from 'react';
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
import { isAndroidShell } from '../app/runtime.ts';
import { haptic } from '../app/haptics.ts';
import { readRecapChipsEnabled, subscribeAndroidPrefs } from '../domain/prefs/androidPrefs.ts';
import { isDeskHidden, readDeskEnabled, subscribeDeskEnabled } from '../domain/home/deskNotePrefs.ts';
import { useBackHandler } from '../app/useBackHandler.ts';
import { BACK_PRIORITY } from '../app/backStack.ts';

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
  /** Android 手机壳底部输入坞 + 全屏输入面板（由 AppViewport 装配） */
  mobileComposer?: ReactNode;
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
  mobileComposer,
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
  const androidShell = isAndroidShell();
  useBackHandler('multi-select', BACK_PRIORITY.edit, multiSelect, () => onMultiSelectChange(false));
  const [recapOn, setRecapOn] = useState(() => readRecapChipsEnabled());
  useEffect(() => subscribeAndroidPrefs(() => setRecapOn(readRecapChipsEnabled())), []);
  // Android：长按卡片直接进入多选并勾中该条（复用现有多选状态机）
  const handleLongPress =
    androidShell && !multiSelect
      ? (id: string) => {
          haptic('impact');
          onMultiSelectChange(true);
          select.toggleSelect(id);
        }
      : undefined;

  // 已经写过笔记（含同步拉回 / 老用户）：首启轻提示直接记为已关闭，之后删光笔记也不再回来
  useEffect(() => {
    if (!isEmpty) dismissFirstRunHint();
  }, [isEmpty]);
  // 桌边旧笺开着且今日未收起时，它默认就显示「那年今日」的卡（池里排第一），同屏不再重复放「那年今日」按钮
  const [deskShowing, setDeskShowing] = useState(() => readDeskEnabled() && !isDeskHidden(todayKey));
  useEffect(() => {
    const sync = () => setDeskShowing(readDeskEnabled() && !isDeskHidden(todayKey));
    sync();
    return subscribeDeskEnabled(sync);
  }, [todayKey]);
  // Android 首页回看 chips 已含「那年今日」时，下方入口行不再重复放一次（M192-01）
  const showOnThisDayChip = androidShell && recapOn && onThisDayTotal > 0;
  const showOnThisDayEntry = onThisDayTotal > 0 && !showOnThisDayChip && !(deskShowing && deskNote);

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
        {androidShell && recapOn && !multiSelect && activeDate === null && activeCategory === null && !isEmpty && (
          <nav className="recap-chips" aria-label={COPY.recapChipsLabel}>
            <button
              type="button"
              className="recap-chip"
              onClick={() => {
                haptic('selection');
                onNavigate('#/review');
              }}
            >
              {COPY.navReview}
            </button>
            <button
              type="button"
              className="recap-chip"
              onClick={() => {
                haptic('selection');
                onNavigate('#/random');
              }}
            >
              {COPY.navRandom}
            </button>
            {showOnThisDayChip && (
              <button
                type="button"
                className="recap-chip"
                onClick={() => {
                  haptic('selection');
                  onNavigate('#/onthisday');
                }}
              >
                {onThisDayHint(onThisDayTotal)}
              </button>
            )}
          </nav>
        )}
        {!multiSelect && activeDate === null && activeCategory === null && !isEmpty && deskNote}
        {!multiSelect && activeDate === null && isEmpty && trashedCount === 0 && <FirstRunHint />}
        {!multiSelect &&
          activeDate === null &&
          activeCategory === null &&
          !isEmpty &&
          (sealedCount > 0 || showOnThisDayEntry) && (
            <div className="mt-3 flex flex-wrap gap-2">
              {sealedCount > 0 && (
                <button
                  type="button"
                  className="btn btn-line"
                  data-view-prefetch="capsules"
                  onClick={() => onNavigate('#/capsules')}
                >
                  <IconLock size={14} />
                  {capsulesHint(sealedCount)}
                </button>
              )}
              {showOnThisDayEntry && (
                <button
                  type="button"
                  className="btn btn-line"
                  data-view-prefetch="onthisday"
                  onClick={() => onNavigate('#/onthisday')}
                >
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
                  <button
                    type="button"
                    className="btn btn-text btn-sm"
                    onClick={() => onNavigate('#/settings/transfer')}
                  >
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
            onLongPress={handleLongPress}
            selecting={multiSelect}
            selectedIds={select.selected}
            onToggleSelect={select.toggleSelect}
            {...actions}
          />
        )}
      </div>
      {!multiSelect && mobileComposer}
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
