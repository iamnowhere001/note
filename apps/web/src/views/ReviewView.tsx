import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { COPY, reviewDoneSummary, reviewEmptyWait, reviewSubtitle, tagLinkTitle } from '../design/copy.ts';
import { IconBook, IconShuffle } from '../components/Icon.tsx';
import { ReviewScopeControls } from '../components/ReviewPrefsPanel.tsx';
import { ReviewStage } from '../components/ReviewStage.tsx';
import {
  bumpReviewSalt,
  markReviewDone,
  readReviewPrefs,
  readReviewSalt,
  recordReviewed,
  subscribeReviewPrefs,
  writeReviewPrefs,
  type ReviewPrefs,
} from '../domain/review/reviewPrefs.ts';
import { pickReviewIds } from '../domain/review/reviewRhythm.ts';
import { reviewEmptyInfo, summarizeReview } from '../domain/review/reviewSession.ts';
import { dateKey, filterReviewScope, tagCounts, type NoteView } from '../domain/notes/view.ts';
import type { NoteActions } from '../types.ts';
import '../styles/views.css';

interface Props extends NoteActions {
  notes: NoteView[];
  now: number;
  userKey: string;
  onLocate: (id: string) => void;
}

/** 每日回顾（v3.0 §3.6 / ADR-0009 / M14-01）：确定性选卡 + 一次一张的回顾舞台 + 完成页与空态引导 */
export function ReviewView({ notes, now, userKey, onLocate, ...actions }: Props) {
  const date = dateKey(now);
  const [prefs, setPrefs] = useState<ReviewPrefs>(() => readReviewPrefs());
  const [salt, setSalt] = useState(() => readReviewSalt(date));
  const [panelOpen, setPanelOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef<HTMLElement>(null);
  const tags = useMemo(() => tagCounts(notes), [notes]);

  useEffect(() => {
    setSalt(readReviewSalt(date));
  }, [date]);

  // 设置以弹窗形式打开时本页不会卸载：订阅偏好变更，关闭设置后立即按新偏好选卡
  useEffect(() => subscribeReviewPrefs(() => setPrefs(readReviewPrefs())), []);

  const updatePrefs = (next: ReviewPrefs) => {
    setPrefs(next);
    writeReviewPrefs(next);
  };

  const candidates = useMemo(() => filterReviewScope(notes, prefs.scopeTag), [notes, prefs.scopeTag]);
  const chosen = useMemo(() => {
    const ids = pickReviewIds(
      candidates.map((n) => ({ id: n.id, createdAt: n.createdAt })),
      {
        now,
        minAgeDays: prefs.minAgeDays,
        count: prefs.count,
        userId: userKey,
        salt,
        date,
      },
      prefs,
    );
    const byId = new Map(candidates.map((n) => [n.id, n]));
    return ids.map((id) => byId.get(id)).filter((n): n is NoteView => n !== undefined);
  }, [candidates, now, prefs.minAgeDays, prefs.count, prefs.rhythm, salt, userKey, date]);

  const chosenKey = chosen.map((n) => n.id).join(',');
  const canShuffle = candidates.length > chosen.length;

  // 换一批 / 偏好变化导致卡片组变化：回到第一张并退出完成页（绘制前重置，避免闪一帧旧状态）
  useLayoutEffect(() => {
    setIndex(0);
    setFinished(false);
  }, [chosenKey]);

  const current = chosen.length === 0 ? null : (chosen[Math.min(index, chosen.length - 1)] ?? null);
  const currentId = current?.id ?? null;

  // 打开有卡片的回顾页即记「今日已回顾」（托盘标记）；每翻到一张才记录这张的已回顾日期（节律加权用）
  useEffect(() => {
    if (chosenKey.length === 0) return;
    markReviewDone(date);
  }, [date, chosenKey]);

  useEffect(() => {
    if (currentId === null) return;
    recordReviewed(date, [currentId]);
  }, [date, currentId]);

  // 看完最后一张后焦点落在完成页，键盘/读屏用户不会丢失位置
  useEffect(() => {
    if (finished) doneRef.current?.focus({ preventScroll: true });
  }, [finished]);

  const scrollToStage = useCallback(() => {
    window.requestAnimationFrame(() => {
      const el = stageRef.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top;
      if (top >= 64) return;
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      window.scrollBy({ top: top - 80, behavior: reduce ? 'auto' : 'smooth' });
    });
  }, []);

  const goPrev = useCallback(() => {
    if (index <= 0) return;
    setIndex(index - 1);
    scrollToStage();
  }, [index, scrollToStage]);

  const goNext = useCallback(() => {
    if (chosen.length === 0) return;
    if (index >= chosen.length - 1) setFinished(true);
    else setIndex(index + 1);
    scrollToStage();
  }, [chosen.length, index, scrollToStage]);

  const jump = useCallback(
    (target: number) => {
      if (target < 0 || target >= chosen.length || target === index) return;
      setIndex(target);
      scrollToStage();
    },
    [chosen.length, index, scrollToStage],
  );

  const shuffle = useCallback(() => {
    setIndex(0);
    setFinished(false);
    setSalt(bumpReviewSalt(date));
    scrollToStage();
  }, [date, scrollToStage]);

  const replay = useCallback(() => {
    setIndex(0);
    setFinished(false);
    scrollToStage();
  }, [scrollToStage]);

  // 键盘 ←/→ 翻看：只在回顾页内（或焦点在 body）生效，弹窗打开或正在输入时不抢键
  useEffect(() => {
    if (chosen.length === 0 || finished) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (target && target !== document.body && !target.closest('.review-page')) return;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft' && index > 0) {
        e.preventDefault();
        goPrev();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [chosen.length, finished, goNext, goPrev, index]);

  const emptyInfo = useMemo(() => reviewEmptyInfo(candidates, prefs.minAgeDays, now), [candidates, prefs.minAgeDays, now]);
  const emptyTitle =
    emptyInfo.total === 0 ? (prefs.scopeTag ? COPY.reviewEmptyScope : COPY.reviewEmptyNoNotes) : COPY.reviewEmpty;
  const emptyHint = emptyInfo.waitDays !== null ? reviewEmptyWait(emptyInfo.waitDays) : null;
  const summary = useMemo(() => summarizeReview(chosen, now), [chosen, now]);

  return (
    <div className="review-page pb-10">
      <div className="page-head">
        <div className="page-head-main">
          <h1 className="page-title">{COPY.reviewTitle}</h1>
          <p className="page-sub tabular">
            {date} · {reviewSubtitle(prefs.minAgeDays, prefs.count)}
            {prefs.scopeTag ? ` · #${prefs.scopeTag}` : ''}
          </p>
        </div>
        <div className="page-head-actions">
          <button
            type="button"
            aria-expanded={panelOpen}
            onClick={() => setPanelOpen((v) => !v)}
            className="btn btn-line btn-sm"
          >
            {COPY.reviewScope}
          </button>
          {canShuffle && (
            <button type="button" onClick={shuffle} className="btn btn-line btn-sm">
              <IconShuffle size={14} />
              {COPY.reviewShuffle}
            </button>
          )}
        </div>
      </div>

      {panelOpen && (
        <div className="panel panel-pad mb-4 animate-in">
          <ReviewScopeControls prefs={prefs} tags={tags} onChange={updatePrefs} idPrefix="review-inline" />
        </div>
      )}

      <div ref={stageRef} className="review-stage-wrap">
        {chosen.length === 0 ? (
          <div className="empty-state">
            <p>{emptyTitle}</p>
            {emptyHint && <p className="empty-state-hint">{emptyHint}</p>}
          </div>
        ) : finished ? (
          <section ref={doneRef} tabIndex={-1} className="panel review-done outline-none" aria-label={COPY.reviewDoneTitle}>
            <span className="review-done-mark" aria-hidden="true">
              <IconBook size={20} />
            </span>
            <h2 className="review-done-title">{COPY.reviewDoneTitle}</h2>
            <p className="review-done-summary tabular">
              {reviewDoneSummary(summary.count, summary.chars, summary.oldestDays)}
            </p>
            {summary.tags.length > 0 && (
              <div className="review-done-tags" role="group" aria-label={COPY.reviewDoneTags}>
                {summary.tags.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    className="tag-inline"
                    title={tagLinkTitle(t.name)}
                    onClick={() => actions.onTag(t.name)}
                  >
                    #{t.name}{' '}
                    <span className="tabular text-[11px] text-[var(--ink-muted)]">{t.count}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="review-done-actions">
              {canShuffle && (
                <button type="button" className="btn btn-primary" onClick={shuffle}>
                  <IconShuffle size={14} />
                  {COPY.reviewShuffle}
                </button>
              )}
              <button type="button" className={canShuffle ? 'btn btn-line' : 'btn btn-primary'} onClick={replay}>
                {COPY.reviewReplay}
              </button>
            </div>
            <p className="review-done-next">{COPY.reviewDoneNext}</p>
          </section>
        ) : current ? (
          <ReviewStage
            note={current}
            now={now}
            index={index}
            total={chosen.length}
            onPrev={goPrev}
            onNext={goNext}
            onJump={jump}
            onLocate={onLocate}
            onTag={actions.onTag}
          />
        ) : null}
      </div>
    </div>
  );
}