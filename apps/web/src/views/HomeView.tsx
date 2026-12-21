import type { ReactNode } from 'react';
import { COPY, capsulesHint, onThisDayHint, trashOnlyHome } from '../design/copy.ts';
import type { DayGroup, NoteView } from '../domain/notes/view.ts';
import type { NoteCategory } from '../domain/notes/categoryFilter.ts';
import { DateFilterBar } from '../components/DateFilterBar.tsx';
import { CategoryFilterBar } from '../components/CategoryFilterBar.tsx';
import { MemoList } from '../components/MemoList.tsx';
import { IconLock } from '../components/Icon.tsx';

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
  actions: HomeActions;
  onNavigate: (hash: string) => void;
}

/** 全部笔记主时间线：筛选条 + 输入台 + 时间胶囊/那年今日入口 + 空态与卡片流 */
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
  actions,
  onNavigate,
}: Props) {
  return (
    <>
      {activeDate !== null && <DateFilterBar date={activeDate} count={shownCount} onClear={() => onNavigate('#/')} />}
      {activeCategory !== null && <CategoryFilterBar category={activeCategory} count={shownCount} onClear={() => onNavigate('#/')} />}
      {(activeDate === null || activeDate === todayKey) && composer}
      {activeDate === null && activeCategory === null && !isEmpty && (sealedCount > 0 || onThisDayTotal > 0) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {sealedCount > 0 && (
            <button type="button" className="btn btn-line" onClick={() => onNavigate('#/capsules')}>
              <IconLock size={14} />
              {capsulesHint(sealedCount)}
            </button>
          )}
          {onThisDayTotal > 0 && (
            <button type="button" className="btn btn-line" onClick={() => onNavigate('#/onthisday')}>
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
            <p className="empty-state-hint">{COPY.emptyFirstHint}</p>
          )}
        </div>
      ) : visibleActiveCount === 0 ? (
        <p className="empty-state">{COPY.allSealedHome}</p>
      ) : (
        <MemoList pinned={pinned} timeline={timeline} groups={groups} now={dayNow} freshId={freshId} focusId={focusId} {...actions} />
      )}
    </>
  );
}