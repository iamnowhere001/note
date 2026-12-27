import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { COPY, capsulesHint, onThisDayHint, tagSelectHeader, trashOnlyHome } from '../design/copy.ts';
import type { DayGroup, NoteView } from '../domain/notes/view.ts';
import type { NoteCategory } from '../domain/notes/categoryFilter.ts';
import type { TagCandidate } from '../domain/tags/tagCompletion.ts';
import { richToPlain } from '../domain/rich/richText.ts';
import { dismissFirstRunHint } from '../domain/prefs/firstRunHint.ts';
import { BatchTagDialog } from '../components/tags/BatchTagDialog.tsx';
import { MemoList } from '../components/notes/MemoList.tsx';
import { FirstRunHint } from '../components/notes/FirstRunHint.tsx';
import { IconCheck, IconCopy, IconLock, IconTag, IconTrash } from '../components/icons/Icon.tsx';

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
  actions,
  onNavigate,
  multiSelect,
  onMultiSelectChange,
  tags,
  onAddTagMany,
  onDeleteMany,
}: Props) {
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [tagDialogOpen, setTagDialogOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<number | null>(null);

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

  // 已经写过笔记（含同步拉回 / 老用户）：首启轻提示直接记为已关闭，之后删光笔记也不再回来
  useEffect(() => {
    if (!isEmpty) dismissFirstRunHint();
  }, [isEmpty]);

  const listedIds = useMemo(() => [...pinned, ...timeline].map((n) => n.id), [pinned, timeline]);
  const selectedIds = useMemo(() => listedIds.filter((id) => selected.has(id)), [listedIds, selected]);
  const allSelected = listedIds.length > 0 && selectedIds.length === listedIds.length;
  const hasSelection = selectedIds.length > 0;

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
    const byId = new Map([...pinned, ...timeline].map((n) => [n.id, n] as const));
    const text = selectedIds
      .map((id) => byId.get(id))
      .filter((n): n is NoteView => n !== undefined)
      .map((n) => richToPlain(n.content).trim())
      .filter((s) => s.length > 0)
      .join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // 剪贴板权限不足时保持选中态，用户可重试
    }
  };

  const deleteSelected = () => {
    if (selectedIds.length === 0) return;
    onDeleteMany(selectedIds);
    setSelected(new Set());
    onMultiSelectChange(false);
  };

  return (
    <>
      {multiSelect && (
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
      )}
      {!multiSelect && (activeDate === null || activeDate === todayKey) && composer}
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
            <p className="empty-state-hint">{COPY.emptyFirstHint}</p>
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
          selectedIds={selected}
          onToggleSelect={toggleSelect}
          {...actions}
        />
      )}
      {multiSelect && (
        <div className="tag-select-bar" role="toolbar" aria-label={COPY.tagPageMultiSelect}>
          <button type="button" className="tag-select-act" onClick={() => setTagDialogOpen(true)} disabled={!hasSelection}>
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
      {tagDialogOpen && (
        <BatchTagDialog
          count={selectedIds.length}
          tags={tags}
          onClose={() => setTagDialogOpen(false)}
          onSubmit={(name) => onAddTagMany(selectedIds, name)}
        />
      )}
    </>
  );
}