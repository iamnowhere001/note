/**
 * 随机漫步（v3.0 §3.7 / M41-01 / ADR-0027）：循迹与随缘双步法。
 * 循迹：沿本机特征向量与标签线索从当前笔记走向相关旧笔记，说明「为什么走到这里」；随缘：保持原 pickRandom 语义。
 * 本机即时计算、不联网；沿途一问的本机提示与后续大模型批注接缝见 domain/walk/guide.ts。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { COPY } from '../design/copy.ts';
import { walkStepLabel } from '../design/walkCopy.ts';
import { SelectField } from '../components/ui/SelectField.tsx';
import { WalkCover } from '../components/walk/WalkCover.tsx';
import { WalkStage, type WalkDirection } from '../components/walk/WalkStage.tsx';
import { WalkSummary } from '../components/walk/WalkSummary.tsx';
import { filterReviewScope, formatCardTime, tagCounts, type NoteView } from '../domain/notes/view.ts';
import { readWalkGuideEnabled, subscribeSmartPrefs } from '../domain/prefs/smartPrefs.ts';
import { appendRecallEvent, makeRecallEvent } from '../domain/recall/events.ts';
import { readWalkTrails, recordWalkTrail, trailFromRecord, type WalkTrailRecord } from '../domain/walk/trails.ts';
import { walkNoteContent } from '../domain/walk/walkNote.ts';
import {
  driftPick,
  driftStep,
  edgeKey,
  pickTraceStart,
  poolOldestDays,
  pruneEdges,
  pruneTrail,
  rankWalkCandidates,
  startStep,
  summarizeWalk,
  traceStep,
  usedTargetsFrom,
  type WalkCandidate,
  type WalkMode,
  type WalkStep,
} from '../domain/walk/walk.ts';
import {
  loadRecentWalk,
  pushRecentId,
  readWalkMode,
  readWalkSession,
  saveRecentWalk,
  writeWalkMode,
  writeWalkSession,
} from '../domain/walk/walkSession.ts';
import { RECALL_KICKERS } from '../design/viewLazyCopy.ts';
import type { NoteActions } from '../types.ts';
import '../styles/walk.css';
import '../styles/page.css';
import '../styles/recall-lens.css';

interface Props extends NoteActions {
  notes: NoteView[];
  now: number;
  onBack: () => void;
  /** 收步页「写一张 / 把这一问带回回顾」：在时间线新建一张笔记（未提供时不显示入口） */
  onCreate?: (content: string) => void;
}

function modeLabel(mode: WalkMode): string {
  return mode === 'trace' ? COPY.walkModeTrace : COPY.walkModeDrift;
}

export function RandomView({ notes, now, onBack, onCreate, ...actions }: Props) {
  const [initial] = useState(() => readWalkSession());
  const [mode, setMode] = useState<WalkMode>(() => initial?.mode ?? readWalkMode());
  const [scopeTag, setScopeTag] = useState<string | null>(() => initial?.scopeTag ?? null);
  const [trailRaw, setTrailRaw] = useState<WalkStep[]>(() => initial?.trail ?? []);
  const [usedEdges, setUsedEdges] = useState<string[]>(() => initial?.usedEdges ?? []);
  const [recent, setRecent] = useState<string[]>(() => loadRecentWalk());
  const [recentTrails, setRecentTrails] = useState<WalkTrailRecord[]>(() => readWalkTrails());
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [direction, setDirection] = useState<WalkDirection>('none');
  const [guideOn, setGuideOn] = useState(readWalkGuideEnabled);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => subscribeSmartPrefs(() => setGuideOn(readWalkGuideEnabled())), []);

  const tags = useMemo(() => tagCounts(notes), [notes]);
  const pool = useMemo(() => filterReviewScope(notes, scopeTag), [notes, scopeTag]);
  // 范围标签下没有、但库里有笔记：先给「看全部」清掉范围；整库为空时只给「去写一条」
  const scopedEmpty = pool.length === 0 && scopeTag !== null && notes.length > 0;
  const poolById = useMemo(() => new Map(pool.map((note) => [note.id, note])), [pool]);

  // 足迹与候选池对齐：被删除、换了范围或断链的步骤自动截断为合法前缀
  const trail = useMemo(() => pruneTrail(trailRaw, new Set(poolById.keys())), [trailRaw, poolById]);
  const lastStep: WalkStep | null = trail.length > 0 ? trail[trail.length - 1]! : null;
  const current = lastStep ? poolById.get(lastStep.noteId) ?? null : null;
  const visitedIds = useMemo(() => trail.map((step) => step.noteId), [trail]);
  const visitedSet = useMemo(() => new Set(visitedIds), [visitedIds]);
  const candidates = useMemo(() => {
    if (mode !== 'trace' || current === null) return [];
    return rankWalkCandidates(current, pool, {
      excludeIds: visitedIds,
      excludeEdgeTargets: usedTargetsFrom(usedEdges, current.id),
    });
  }, [mode, current, pool, visitedIds, usedEdges]);
  const deadEnd = mode === 'trace' && current !== null && candidates.length === 0;
  const summary = useMemo(() => summarizeWalk(trail, pool, now), [trail, pool, now]);

  // 外部数据变化导致足迹被裁剪时，把状态同步成合法足迹
  useEffect(() => {
    if (trail.length !== trailRaw.length) setTrailRaw(trail);
  }, [trail, trailRaw]);

  // 会话持久化（本窗口 sessionStorage）：刷新或从标签页返回后可续走
  useEffect(() => {
    writeWalkSession({ mode, scopeTag, trail, usedEdges: pruneEdges(usedEdges, trail) });
  }, [mode, scopeTag, trail, usedEdges]);

  const remember = useCallback((id: string) => {
    setRecent((prev) => {
      const next = pushRecentId(prev, id);
      saveRecentWalk(next);
      return next;
    });
  }, []);

  const changeMode = useCallback((next: WalkMode) => {
    setMode(next);
    writeWalkMode(next);
  }, []);

  const changeScope = useCallback((value: string) => {
    const tag = value || null;
    setScopeTag(tag);
    setTrailRaw([]);
    setUsedEdges([]);
    setSummaryOpen(false);
    setDirection('none');
  }, []);

  const start = useCallback(() => {
    const picked = mode === 'trace' ? pickTraceStart(pool, recent) : driftPick(pool, null, recent);
    if (!picked) return;
    setSummaryOpen(false);
    setDirection('none');
    setTrailRaw([startStep(picked.id)]);
    setUsedEdges([]);
    remember(picked.id);
  }, [mode, pool, recent, remember]);

  const goCandidate = useCallback(
    (candidate: WalkCandidate) => {
      if (!current) return;
      setSummaryOpen(false);
      setDirection('next');
      setTrailRaw([...trail, traceStep(current.id, candidate)]);
      setUsedEdges([...pruneEdges(usedEdges, trail), edgeKey(current.id, candidate.id)]);
      remember(candidate.id);
    },
    [current, trail, usedEdges, remember],
  );

  const driftNext = useCallback(() => {
    // 足迹是一条不重复的简单路径：随缘先翻还没走过的卡；整池都走过一圈时重新洗牌开一程
    const fresh = pool.filter((note) => !visitedSet.has(note.id));
    if (fresh.length > 0) {
      const picked = driftPick(fresh, null, recent);
      if (!picked) return;
      setSummaryOpen(false);
      setDirection(trail.length === 0 ? 'none' : 'next');
      setTrailRaw([...trail, trail.length === 0 ? startStep(picked.id) : driftStep(picked.id)]);
      remember(picked.id);
      return;
    }
    const picked = driftPick(pool, current?.id ?? null, recent);
    if (!picked) return;
    setSummaryOpen(false);
    setDirection('none');
    setTrailRaw([startStep(picked.id)]);
    setUsedEdges([]);
    remember(picked.id);
  }, [pool, current, recent, trail, visitedSet, remember]);

  const advance = useCallback(() => {
    if (mode === 'trace') {
      const top = candidates[0];
      if (top) goCandidate(top);
      return;
    }
    driftNext();
  }, [mode, candidates, goCandidate, driftNext]);

  const jumpTo = useCallback(
    (index: number) => {
      if (index < 0 || index >= trail.length - 1) return;
      const nextTrail = trail.slice(0, index + 1);
      setDirection('prev');
      setSummaryOpen(false);
      setTrailRaw(nextTrail);
      setUsedEdges(pruneEdges(usedEdges, nextTrail));
    },
    [trail, usedEdges],
  );

  const backStep = useCallback(() => {
    if (trail.length > 1) jumpTo(trail.length - 2);
  }, [trail.length, jumpTo]);

  // 收步：记一条 walk_done（步数 = 走过的步，不含起点），供后续「回看」统计与周报聚合
  const openSummary = useCallback(() => {
    setSummaryOpen(true);
    if (trail.length >= 2) {
      const saved = recordWalkTrail({
        endedAt: now,
        mode,
        steps: trail.length - 1,
        noteIds: trail.map((step) => step.noteId),
        tags: summary.tags.map((t) => t.name),
      });
      setRecentTrails(saved);
      appendRecallEvent(
        makeRecallEvent('walk_done', now, {
          noteId: trail[0]?.noteId,
          meta: { steps: trail.length - 1, mode },
        }),
      );
    }
  }, [mode, now, summary.tags, trail]);

  const openTrail = useCallback(
    (record: WalkTrailRecord) => {
      const next = trailFromRecord(record, poolById);
      if (next.length < 2) return;
      setTrailRaw(next);
      setUsedEdges([]);
      setSummaryOpen(false);
      setDirection('none');
    },
    [poolById],
  );

  const writeFromWalk = useCallback(
    (kind: 'write' | 'ask') => {
      if (!onCreate) return;
      const content = walkNoteContent(trail, poolById, now, kind, COPY.walkWriteLead, COPY.walkAskLead);
      if (content.length > 0) onCreate(content);
    },
    [onCreate, poolById, trail, now],
  );

  const again = useCallback(() => {
    setTrailRaw([]);
    setUsedEdges([]);
    setSummaryOpen(false);
    setDirection('none');
  }, []);

  const resumeFromSummary = useCallback(
    (index: number) => {
      const nextTrail = trail.slice(0, index + 1);
      setTrailRaw(nextTrail);
      setUsedEdges(pruneEdges(usedEdges, nextTrail));
      setSummaryOpen(false);
      setDirection('none');
    },
    [trail, usedEdges],
  );

  // 键盘：→ 下一条、← 退回上一步（弹窗打开、输入中、小结页与封面不抢键）
  useEffect(() => {
    if (current === null || summaryOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target && target !== document.body && !target.closest('.walk-page')) return;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      if (event.key === 'ArrowRight') {
        if (deadEnd) return;
        event.preventDefault();
        advance();
      } else if (event.key === 'ArrowLeft' && trail.length > 1) {
        event.preventDefault();
        backStep();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [current, summaryOpen, deadEnd, advance, backStep, trail.length]);

  // 新的一步把笔记带回视野（与每日回顾一致的滚动收敛）
  useEffect(() => {
    if (!current) return;
    const frame = window.requestAnimationFrame(() => {
      const el = stageRef.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top;
      if (top >= 64) return;
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      window.scrollBy({ top: top - 84, behavior: reduce ? 'auto' : 'smooth' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [current, trail.length]);

  const liveText = current
    ? `${walkStepLabel(trail.length)} · ${formatCardTime(current.createdAt)}`
    : summaryOpen
      ? COPY.walkSummaryTitle
      : '';

  const stage = !current ? (
    <WalkCover
      total={pool.length}
      oldestDays={poolOldestDays(pool, now)}
      mode={mode}
      onMode={changeMode}
      onStart={start}
      onBack={onBack}
    />
  ) : summaryOpen ? (
    <WalkSummary
      trail={trail}
      poolById={poolById}
      summary={summary}
      onResume={resumeFromSummary}
      onAgain={again}
      onBack={onBack}
      onTag={actions.onTag}
      recent={recentTrails}
      onOpenTrail={openTrail}
      onWrite={onCreate ? () => writeFromWalk('write') : undefined}
      onAsk={onCreate ? () => writeFromWalk('ask') : undefined}
    />
  ) : (
    <WalkStage
      {...actions}
      mode={mode}
      onMode={changeMode}
      poolById={poolById}
      trail={trail}
      current={current}
      candidates={candidates}
      deadEnd={deadEnd}
      direction={direction}
      guideOn={guideOn}
      now={now}
      onCandidate={goCandidate}
      onNext={advance}
      onDrift={driftNext}
      onBackStep={backStep}
      onJump={jumpTo}
      onSummary={openSummary}
      onBack={onBack}
    />
  );

  return (
    <div className="walk-page pb-10">
      <div className="page-head">
        <div className="page-head-main">
          <p className="page-kicker">{RECALL_KICKERS.random}</p>
          <h1 className="page-title">{COPY.randomTitle}</h1>
          {current !== null && !summaryOpen ? (
            <p className="page-sub tabular">
              {walkStepLabel(trail.length)} · {modeLabel(mode)}
            </p>
          ) : null}
        </div>
        <div className="page-head-actions">
          <SelectField ariaLabel={COPY.randomScopeLabel} value={scopeTag ?? ''} onChange={changeScope} size="sm">
            <option value="">{COPY.randomAll}</option>
            {tags.map((tag) => (
              <option key={tag.key} value={tag.key}>
                #{tag.name}
              </option>
            ))}
          </SelectField>
        </div>
      </div>

      <div ref={stageRef}>
        {pool.length === 0 ? (
          <div className="paper-empty">
            <p className="empty-state">{scopeTag ? COPY.walkEmptyScope : COPY.randomEmpty}</p>
            <div className="paper-empty-actions">
              {scopedEmpty && (
                <button type="button" className="btn btn-primary" onClick={() => changeScope('')}>
                  {COPY.randomEmptyAll}
                </button>
              )}
              <button type="button" className={`btn ${scopedEmpty ? 'btn-line' : 'btn-primary'}`} onClick={onBack}>
                {COPY.emptyWriteAction}
              </button>
            </div>
          </div>
        ) : (
          stage
        )}
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {liveText}
      </p>
    </div>
  );
}