/** 相关笔记弹窗：左栏是本笔记、右栏是它想起的相关笔记，两边都复用 MemoCard（编辑/置顶/历史/复制/删除/标签/图片一致） */
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { COPY, relatedCountLabel } from '../design/copy.ts';
import { annotPairWith } from '../design/annotationCopy.ts';
import { isAnnotationEligible, type AnnotationInput } from '../domain/ai/annotation.ts';
import { splitCardTags, type NoteView } from '../domain/notes/view.ts';
import { findRelatedMatches } from '../domain/notes/related.ts';
import { findRelatedLessons } from '../domain/learn/relatedLessons.ts';
import { useLlmTaskReady } from '../hooks/useLlm.ts';
import { DialogShell } from '../components/ui/DialogShell.tsx';
import { MemoCard } from '../components/notes/MemoCard.tsx';
import { RelatedPickHeader, RelatedPickNotice } from '../components/notes/RelatedPickControls.tsx';
import { RelatedLessonsRow } from '../components/notes/RelatedLessonsRow.tsx';
import { useRelatedPick } from '../components/notes/useRelatedPick.ts';
import { IconArrowLeft, IconArrowRight, IconSpark } from '../components/icons/Icon.tsx';
import relatedCss from '../styles/related.css?inline';

// 批注组件按需加载：只在点「对读批注」后下载，相关笔记弹窗本身保持轻量
const AnnotationNoteLazy = lazy(() =>
  import('../components/review/AnnotationNote.tsx').then((m) => ({ default: m.AnnotationNote })),
);

function pairExcerpt(content: string): string {
  const body = splitCardTags(content).body.replace(/\s+/g, ' ').trim();
  const chars = Array.from(body);
  return chars.length > 16 ? `${chars.slice(0, 16).join('')}…` : body;
}

export interface RelatedActions {
  onPin: (id: string) => void;
  onEdit: (id: string, content: string, attachmentIds?: string[]) => void;
  onDelete: (id: string) => void;
  onTag: (name: string) => void;
  canCopyLink?: boolean;
}

interface Props {
  noteId: string;
  notes: readonly NoteView[];
  now: number;
  actions: RelatedActions;
  /** 上层还有历史版本 / 搜索弹层时暂停键盘接管 */
  paused?: boolean;
  onClose: () => void;
  onLocate: (id: string) => void;
}

const NARROW_QUERY = '(max-width: 767px)';

function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.matchMedia(NARROW_QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(NARROW_QUERY);
    const onChange = () => setNarrow(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return narrow;
}

export function RelatedDialog({ noteId, notes, now, actions, paused = false, onClose, onLocate }: Props) {
  // 弹窗样式只在打开时注入：不占首屏 CSS 预算（与 settings.css / conflicts.css 同一做法）
  useLayoutEffect(() => {
    const style = document.createElement('style');
    style.dataset.relatedCss = '';
    style.textContent = relatedCss;
    document.head.appendChild(style);
    return () => style.remove();
  }, []);

  const narrow = useNarrow();
  const llmReady = useLlmTaskReady('annotation.pair');
  const relatedPickReady = useLlmTaskReady('related.pick');
  const [currentId, setCurrentId] = useState(noteId);
  const [stack, setStack] = useState<string[]>([]);
  const [pane, setPane] = useState<'current' | 'related'>('current');
  const [pairId, setPairId] = useState<string | null>(null);
  const leftScrollRef = useRef<HTMLDivElement>(null);
  const rightScrollRef = useRef<HTMLDivElement>(null);
  const currentTitleRef = useRef<HTMLHeadingElement>(null);
  const pairRef = useRef<HTMLDivElement>(null);
  const focusTitleNext = useRef(false);

  const current = useMemo(
    () => notes.find((n) => n.id === currentId && n.deletedAt === null) ?? null,
    [notes, currentId],
  );

  const related = useMemo(() => {
    if (!current) return [];
    const byId = new Map(notes.map((n) => [n.id, n]));
    return findRelatedMatches(current, notes).flatMap((match) => {
      const note = byId.get(match.id);
      return note ? [{ match, note }] : [];
    });
  }, [current, notes]);

  const pick = useRelatedPick({ current, related, ready: relatedPickReady });
  // 相关的讲次（M175-02）：与「回到你的笔记」同一把尺反向打分，取 Top 1–2 讲；不参与相关笔记排序
  const relatedLessons = useMemo(() => (current ? findRelatedLessons(current.content) : []), [current]);
  const hasCurrent = current !== null;
  const stackDepth = stack.length;

  // 当前笔记被删除（或不再可见）时：能退回上一张就退回，否则关闭弹窗
  useEffect(() => {
    if (hasCurrent) return;
    let next = [...stack];
    let fallback: string | null = null;
    while (next.length > 0) {
      const candidate = next.pop() as string;
      if (notes.some((n) => n.id === candidate && n.deletedAt === null)) {
        fallback = candidate;
        break;
      }
    }
    if (fallback !== null) {
      focusTitleNext.current = true;
      setStack(next);
      setCurrentId(fallback);
      setPane('current');
    } else {
      onClose();
    }
  }, [hasCurrent, stack, notes, onClose]);

  // 切换当前笔记后：两栏各自回到顶部、收起上一对的对读批注，键盘切换时把焦点交给左栏标题
  useEffect(() => {
    setPairId(null);
    if (leftScrollRef.current) leftScrollRef.current.scrollTop = 0;
    if (rightScrollRef.current) rightScrollRef.current.scrollTop = 0;
    if (!focusTitleNext.current) return;
    focusTitleNext.current = false;
    const raf = window.requestAnimationFrame(() => currentTitleRef.current?.focus({ preventScroll: true }));
    return () => window.cancelAnimationFrame(raf);
  }, [currentId]);

  // 对读对象：右栏某张相关卡；它被删或不再相关时自动收起对读批注
  const pairTarget = useMemo(
    () => (pairId === null ? null : (related.find((item) => item.note.id === pairId) ?? null)),
    [related, pairId],
  );

  useEffect(() => {
    if (pairId !== null && pairTarget === null) setPairId(null);
  }, [pairId, pairTarget]);

  useEffect(() => {
    if (!llmReady) setPairId(null);
  }, [llmReady]);

  // 打开对读批注后把它滚进左栏可视区（窄屏已切回本笔记页签）
  useEffect(() => {
    if (pairId === null) return;
    const raf = window.requestAnimationFrame(() => pairRef.current?.scrollIntoView({ block: 'nearest' }));
    return () => window.cancelAnimationFrame(raf);
  }, [pairId]);

  const promote = useCallback(
    (id: string) => {
      if (id === currentId) return;
      focusTitleNext.current = true;
      setStack((prev) => [...prev, currentId]);
      setCurrentId(id);
      setPane('current');
    },
    [currentId],
  );

  const goBack = useCallback(() => {
    let next = [...stack];
    let target: string | null = null;
    while (next.length > 0) {
      const candidate = next.pop() as string;
      if (notes.some((n) => n.id === candidate && n.deletedAt === null)) {
        target = candidate;
        break;
      }
    }
    if (target === null) {
      setStack([]);
      return;
    }
    focusTitleNext.current = true;
    setStack(next);
    setCurrentId(target);
    setPane('current');
  }, [notes, stack]);

  const handleTag = useCallback(
    (name: string) => {
      onClose();
      actions.onTag(name);
    },
    [actions, onClose],
  );

  const handleLocate = useCallback(
    (id: string) => {
      onClose();
      onLocate(id);
    },
    [onClose, onLocate],
  );

  // 保存编辑后正文哈希变化：收起对读批注，绝不在后台自动再请求一次
  const handleEdit = useCallback(
    (id: string, content: string, attachmentIds?: string[]) => {
      setPairId(null);
      actions.onEdit(id, content, attachmentIds);
    },
    [actions],
  );

  const handleDelete = useCallback(
    (id: string) => {
      setPairId(null);
      actions.onDelete(id);
    },
    [actions],
  );

  const pairInput = useMemo<AnnotationInput | null>(() => {
    if (!current || !pairTarget) return null;
    const tagNames = new Map(splitCardTags(current.content).tags.map((t) => [t.key, t.name]));
    return {
      noteId: current.id,
      content: current.content,
      ageDays: Math.max(0, Math.floor((now - current.createdAt) / 86_400_000)),
      sharedTags: pairTarget.match.sharedTags.map((key) => tagNames.get(key) ?? key),
      pairNoteId: pairTarget.note.id,
      pairContent: pairTarget.note.content,
      pairRelation: pairTarget.match.percent,
    };
  }, [current, pairTarget, now]);

  const openPair = useCallback(
    (id: string) => {
      setPairId(id);
      if (narrow) setPane('current');
    },
    [narrow],
  );

  const canPair = llmReady && current !== null && isAnnotationEligible(current.content);

  const shared = {
    now,
    onPin: actions.onPin,
    onEdit: handleEdit,
    onDelete: handleDelete,
    onTag: handleTag,
    canCopyLink: actions.canCopyLink,
    // 相关笔记弹窗不挂普通单卡批注入口；只在右栏工具栏提供「对读批注」（M56-01）
    annotationEntry: 'none' as const,
  };

  if (!current) return null;

  const relatedCount = relatedCountLabel(related.length);

  return (
    <DialogShell
      title={COPY.relatedDialogTitle}
      subtitle={COPY.relatedDialogSub}
      onClose={onClose}
      panelClassName="related-dialog"
      overlayClassName="related-overlay"
      paused={paused}
      closeLabel={COPY.close}
    >
      <div className="related-tabs" role="group" aria-label={COPY.relatedDialogTitle}>
        <button
          type="button"
          className="related-tab"
          aria-pressed={pane === 'current'}
          onClick={() => setPane('current')}
        >
          {COPY.relatedPaneCurrent}
        </button>
        <button
          type="button"
          className="related-tab"
          aria-pressed={pane === 'related'}
          onClick={() => setPane('related')}
        >
          {COPY.relatedPaneRelated}
          <span className="related-tab-count tabular">{related.length}</span>
        </button>
      </div>

      <div className="related-body">
        <section
          className="related-pane is-current"
          aria-label={COPY.relatedPaneCurrent}
          hidden={narrow && pane !== 'current'}
        >
          <header className="related-pane-head">
            <div className="related-pane-head-main">
              {stackDepth > 0 && (
                <button type="button" className="related-back" onClick={goBack} title={COPY.relatedBackHint}>
                  <IconArrowLeft size={14} />
                  {COPY.relatedBack}
                </button>
              )}
              <h3 ref={currentTitleRef} tabIndex={-1} className="related-pane-title">
                <IconSpark size={12} />
                {COPY.relatedPaneCurrent}
              </h3>
            </div>
            <button
              type="button"
              className="related-locate"
              onClick={() => handleLocate(current.id)}
              title={COPY.relatedLocate}
            >
              {COPY.relatedLocate}
              <IconArrowRight size={14} />
            </button>
          </header>
          <div ref={leftScrollRef} className="related-pane-scroll">
            <ul className="memo-list related-list related-list-current">
              <MemoCard key={current.id} note={current} {...shared} hideRelated defaultExpanded />
            </ul>
            {pairInput && pairTarget ? (
              <div ref={pairRef} className="related-annot">
                <p className="related-annot-lead">{annotPairWith(pairExcerpt(pairTarget.note.content))}</p>
                <Suspense fallback={null}>
                  <AnnotationNoteLazy
                    key={pairTarget.note.id}
                    input={pairInput}
                    label={COPY.annotPair}
                    now={now}
                    autoAsk
                    onCollapse={() => setPairId(null)}
                  />
                </Suspense>
              </div>
            ) : null}
          </div>
        </section>

        <section
          className="related-pane is-related"
          aria-label={COPY.relatedPaneRelated}
          hidden={narrow && pane !== 'related'}
        >
          <header className="related-pane-head">
            <div className="related-pane-head-main">
              <h3 className="related-pane-title">
                <IconSpark size={12} />
                {COPY.relatedPaneRelated}
                {related.length > 0 && <span className="related-count tabular">{relatedCount}</span>}
              </h3>
            </div>
            <RelatedPickHeader pick={pick} ready={relatedPickReady} relatedCount={related.length} />
          </header>
          <div ref={rightScrollRef} className="related-pane-scroll">
            {related.length > 0 ? <RelatedPickNotice pick={pick} /> : null}
            {related.length === 0 ? (
              <div className="related-empty" role="status">
                <span className="related-empty-icon" aria-hidden="true">
                  <IconSpark size={18} />
                </span>
                <p className="related-empty-title">{COPY.relatedEmpty}</p>
                <p className="related-empty-hint">{COPY.relatedEmptyHint}</p>
              </div>
            ) : (
              <ul className="memo-list related-list">
                {pick.items.map(({ match, note, reason }) => (
                  <MemoCard
                    key={note.id}
                    note={note}
                    {...shared}
                    aiReason={reason}
                    relation={{ percent: match.percent, sharedTags: match.sharedTags, clues: match.clues }}
                    onOpenRelated={() => promote(note.id)}
                    relatedLabel={COPY.relatedPromote}
                    relatedTitle={COPY.relatedPromoteHint}
                    toolbarExtra={
                      canPair && isAnnotationEligible(note.content) ? (
                        <button type="button" className="related-pair-annot" onClick={() => openPair(note.id)}>
                          {COPY.annotPair}
                        </button>
                      ) : undefined
                    }
                  />
                ))}
              </ul>
            )}
            <RelatedLessonsRow lessons={relatedLessons} />
          </div>
        </section>
      </div>
    </DialogShell>
  );
}
