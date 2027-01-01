import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { COPY, dayFolioCount, folioYearLabel } from '../../design/copy.ts';
import type { DayGroup, NoteView } from '../../domain/notes/view.ts';
import { BackTop } from '../shell/BackTop.tsx';
import { MemoCard } from './MemoCard.tsx';
import { IconPin } from '../icons/Icon.tsx';
import { isAndroidShell } from '../../app/runtime.ts';
import { cardRenderChunk, initialCardLimit } from './feedPaging.ts';

interface ListProps {
  pinned: NoteView[];
  timeline: NoteView[];
  groups: Array<DayGroup<NoteView>>;
  now: number;
  onPin: (id: string) => void;
  onEdit: (id: string, content: string, attachmentIds?: string[]) => void;
  onDelete: (id: string) => void;
  onTag: (name: string) => void;
  canCopyLink?: boolean;
  readOnly?: boolean;
  /** 刚创建的笔记：短暂亮起一圈暖金「墨迹未干」光环 */
  freshId?: string | null;
  /** 定位目标：首帧就渲染到它，保证深链定位与无障碍语义 */
  focusId?: string | null;
  /** 多选笔记模式：笔记显示勾选状态 */
  selecting?: boolean;
  selectedIds?: ReadonlySet<string>;
  onToggleSelect?: (id: string) => void;
  /** Android 触屏长按卡片：进入多选并勾中该条（M185-04） */
  onLongPress?: (id: string) => void;
  /** 透传笔记批注入口：'none' 用于「那年今日」等观察视图（不进首版） */
  annotationEntry?: 'menu' | 'none';
}

const EMPTY_SELECTION: ReadonlySet<string> = new Set();

function MemoListInner({
  pinned,
  timeline,
  groups,
  now,
  onPin,
  onEdit,
  onDelete,
  onTag,
  canCopyLink = false,
  readOnly = false,
  freshId = null,
  focusId = null,
  selecting = false,
  selectedIds,
  onToggleSelect,
  onLongPress,
  annotationEntry = 'menu',
}: ListProps) {
  const total = pinned.length + timeline.length;
  const androidShell = isAndroidShell();
  const [limit, setLimit] = useState(() => initialCardLimit(androidShell));
  const sentinelRef = useRef<HTMLDivElement>(null);
  const focusLimit = useMemo(() => {
    if (!focusId) return 0;
    const pinIndex = pinned.findIndex((n) => n.id === focusId);
    if (pinIndex >= 0) return pinIndex + 1;
    const timelineIndex = timeline.findIndex((n) => n.id === focusId);
    return timelineIndex >= 0 ? pinned.length + timelineIndex + 1 : 0;
  }, [focusId, pinned, timeline]);
  const effectiveLimit = Math.max(limit, focusLimit);

  // 分页渐进挂载：只追加不卸载，靠近底部时再渲染下一批，首屏不创建上万张笔记
  useEffect(() => {
    if (effectiveLimit >= total) return;
    const sentinel = sentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        setLimit((prev) => Math.min(total, Math.max(prev, effectiveLimit) + cardRenderChunk(androidShell)));
      },
      { rootMargin: '200px 0px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [androidShell, effectiveLimit, total]);

  const shownPinned = effectiveLimit >= pinned.length ? pinned : pinned.slice(0, effectiveLimit);
  const timelineBudget = Math.max(0, effectiveLimit - shownPinned.length);
  const shownGroups = useMemo(() => {
    if (timelineBudget >= timeline.length) return groups;
    const out: Array<DayGroup<NoteView>> = [];
    let left = timelineBudget;
    for (const g of groups) {
      if (left <= 0) break;
      if (g.notes.length <= left) {
        out.push(g);
        left -= g.notes.length;
      } else {
        out.push({ ...g, notes: g.notes.slice(0, left) });
        left = 0;
      }
    }
    return out;
  }, [groups, timelineBudget, timeline.length]);

  const shared = {
    now,
    onPin,
    onEdit,
    onDelete,
    onTag,
    canCopyLink,
    readOnly,
    selecting,
    onToggleSelect,
    onLongPress,
    annotationEntry,
  };
  const selected = selectedIds ?? EMPTY_SELECTION;
  return (
    <div className="pb-6">
      {shownPinned.length > 0 && (
        <section aria-label={COPY.pinnedTitle}>
          <h2 className="section-head">
            <IconPin size={12} className="text-[var(--accent)]" />
            {COPY.pinnedTitle}
          </h2>
          <ul className="memo-list">
            {shownPinned.map((n) => (
              <MemoCard key={n.id} note={n} fresh={n.id === freshId} selected={selected.has(n.id)} {...shared} />
            ))}
          </ul>
        </section>
      )}
      {timeline.length === 0 && pinned.length === 0 ? (
        <p className="empty-state" />
      ) : (
        shownGroups.map((g) => (
          <section key={g.key} aria-label={g.label}>
            <h2 className="day-head">
              {g.folio ? (
                <>
                  <span className="day-cal" aria-hidden="true">
                    <span className="day-cal-month">{g.folio.month}</span>
                    <span className="day-cal-day tabular">{g.folio.day}</span>
                  </span>
                  <span className="day-head-text" aria-hidden="true">
                    <span className="day-head-title">{g.folio.title}</span>
                    <span className="day-head-sub tabular">
                      {g.folio.year ? `${folioYearLabel(g.folio.year)} · ` : ''}
                      {dayFolioCount(g.notes.length)}
                    </span>
                  </span>
                  <span className="sr-only">{g.label}</span>
                </>
              ) : (
                <span className="day-head-plain">{g.label}</span>
              )}
            </h2>
            <ul className="memo-list">
              {g.notes.map((n) => (
                <MemoCard key={n.id} note={n} fresh={n.id === freshId} selected={selected.has(n.id)} {...shared} />
              ))}
            </ul>
          </section>
        ))
      )}
      {effectiveLimit < total && <div ref={sentinelRef} aria-hidden="true" />}
      {!selecting && <BackTop />}
    </div>
  );
}

export const MemoList = memo(MemoListInner);
