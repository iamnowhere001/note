import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { COPY, reviewDoneSummary, reviewEmptyWait, reviewSubtitle, tagLinkTitle } from '../design/copy.ts';
import { IconBook, IconShuffle } from '../components/icons/Icon.tsx';
import { ReviewStage, type ReviewDirection } from '../components/review/ReviewStage.tsx';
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
import { buildReviewReply, reviewEmptyInfo, summarizeReview } from '../domain/review/reviewSession.ts';
import { readAnnotationQuestions } from '../domain/ai/annotation.ts';
import { useLlmTaskReady } from '../hooks/useLlm.ts';
import {
  annotationQuestions,
  markQuestionAnswered,
  memoQuestions,
  mergeQuestions,
  readQuestions,
  unansweredForNote,
  visibleQuestions,
  writeQuestions,
  type RecallQuestion,
} from '../domain/recall/questions.ts';
import { appendRecallEvent, makeRecallEvent } from '../domain/recall/events.ts';
import { dateKey, filterReviewScope, startOfLocalDay, type NoteView } from '../domain/notes/view.ts';
import { memoByNotes } from '../domain/notes/derivedCache.ts';
import { RECALL_KICKERS } from '../design/viewLazyCopy.ts';
import type { NoteActions } from '../types.ts';
import '../styles/views.css';
import '../styles/page.css';

interface Props extends NoteActions {
  notes: NoteView[];
  now: number;
  userKey: string;
  onLocate: (id: string) => void;
  /** 空态「去写一条」：回首页输入台 */
  onWrite: () => void;
  /** 写一句回应 / 完成页写一句：落成一条新的本机笔记 */
  onCreate: (content: string, attachmentIds?: string[]) => void;
}

/** 每日回顾（v3.0 §3.6 / ADR-0009 / ADR-0039）：确定性选卡 + 一次一张的回顾舞台 + 明确回看动作（看过 / 跳过 / 回应） */
export function ReviewView({ notes, now, userKey, onLocate, onWrite, onCreate, ...actions }: Props) {
  // 选卡与汇总按「天」口径：分钟时钟只用于事件时间与相对时间展示，不再驱动选卡重算（M95-02）
  const dayNow = useMemo(() => startOfLocalDay(now), [now]);
  const date = dateKey(dayNow);
  const [prefs, setPrefs] = useState<ReviewPrefs>(() => readReviewPrefs());
  const [salt, setSalt] = useState(() => readReviewSalt(date));
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  const [direction, setDirection] = useState<ReviewDirection>('none');
  const [doneReply, setDoneReply] = useState('');
  const [doneReplied, setDoneReplied] = useState(false);
  const [questions, setQuestions] = useState<RecallQuestion[]>([]);
  const stageRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef<HTMLElement>(null);
  /** 本次进入页面已记过「看过」的卡片（同一张在同一天不重复写事件与已回顾日期） */
  const seenRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    setSalt(readReviewSalt(date));
  }, [date]);

  // 设置以弹窗形式打开时本页不会卸载：订阅偏好变更，关闭设置后立即按新偏好选卡
  useEffect(() => subscribeReviewPrefs(() => setPrefs(readReviewPrefs())), []);

  const candidates = useMemo(() => filterReviewScope(notes, prefs.scopeTag), [notes, prefs.scopeTag]);
  const chosen = useMemo(() => {
    const ids = pickReviewIds(
      candidates.map((n) => ({ id: n.id, createdAt: n.createdAt })),
      {
        now: dayNow,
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
  }, [candidates, dayNow, prefs.minAgeDays, prefs.count, prefs.rhythm, salt, userKey, date]);

  const chosenKey = chosen.map((n) => n.id).join(',');
  const canShuffle = candidates.length > chosen.length;

  // 换一批 / 偏好变化导致笔记组变化：回到第一张并退出完成页（绘制前重置，避免闪一帧旧状态）
  useLayoutEffect(() => {
    setIndex(0);
    setFinished(false);
    setDirection('none');
    setDoneReply('');
    setDoneReplied(false);
    seenRef.current = new Set();
  }, [chosenKey]);

  // 问句台账（R8）：卡内问句始终收；模型批注一问只在总开关开启时读，关掉后不读不显示
  const llmEnabled = useLlmTaskReady('annotation.single');
  useEffect(() => {
    // 问句扫描按笔记快照缓存：重复进入回顾页不再逐条重扫（取副本，下面还会拼批注问句）
    const incoming = [...memoByNotes(notes, 'questions', () => memoQuestions(notes))];
    if (llmEnabled) incoming.push(...annotationQuestions(readAnnotationQuestions()));
    setQuestions((prev) => {
      const merged = mergeQuestions(prev.length > 0 ? prev : readQuestions(), incoming);
      writeQuestions(merged);
      return merged;
    });
  }, [notes, chosenKey, llmEnabled]);

  const current = chosen.length === 0 ? null : (chosen[Math.min(index, chosen.length - 1)] ?? null);
  const currentId = current?.id ?? null;
  const currentQuestion = currentId ? unansweredForNote(visibleQuestions(questions, llmEnabled), currentId) : null;
  const summary = useMemo(() => summarizeReview(chosen, dayNow), [chosen, dayNow]);

  // 明确回看才算「已看过」（ADR-0039）：翻到卡片本身不再记录；按下一张 / 写完回应才记节律与今日已回顾
  const markSeen = useCallback(
    (noteId: string) => {
      if (seenRef.current.has(noteId)) return;
      seenRef.current.add(noteId);
      recordReviewed(date, [noteId]);
      markReviewDone(date);
      appendRecallEvent(makeRecallEvent('review_seen', now, { noteId }));
    },
    [date, now],
  );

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
    setDirection('prev');
    setIndex(index - 1);
    scrollToStage();
  }, [index, scrollToStage]);

  const goNext = useCallback(() => {
    if (chosen.length === 0) return;
    if (currentId !== null) markSeen(currentId);
    if (index >= chosen.length - 1) setFinished(true);
    else {
      setDirection('next');
      setIndex(index + 1);
    }
    scrollToStage();
  }, [chosen.length, currentId, index, markSeen, scrollToStage]);

  /** 跳过：只记一条跳过事件，不写已回顾日期、不点「今日已回顾」、不影响节律 */
  const skip = useCallback(() => {
    if (chosen.length === 0) return;
    if (currentId !== null) appendRecallEvent(makeRecallEvent('review_skip', now, { noteId: currentId }));
    if (index >= chosen.length - 1) setFinished(true);
    else {
      setDirection('next');
      setIndex(index + 1);
    }
    scrollToStage();
  }, [chosen.length, currentId, index, now, scrollToStage]);

  /** 写一句回应：落成带原卡 @提及 的新笔记，并记为已看过 + 回应 */
  const reply = useCallback(
    (text: string) => {
      if (current === null) return;
      const content = buildReviewReply(current, text);
      if (content.length === 0) return;
      onCreate(content);
      markSeen(current.id);
      appendRecallEvent(makeRecallEvent('review_reply', now, { noteId: current.id }));
      if (currentQuestion) {
        setQuestions((prev) => {
          const next = markQuestionAnswered(prev, currentQuestion.id, now);
          writeQuestions(next);
          return next;
        });
      }
      if (index >= chosen.length - 1) setFinished(true);
      else {
        setDirection('next');
        setIndex(index + 1);
      }
      scrollToStage();
    },
    [chosen.length, current, currentQuestion, index, markSeen, now, onCreate, scrollToStage],
  );

  const submitDoneReply = useCallback(() => {
    const text = doneReply.trim();
    if (text.length === 0) return;
    onCreate(text);
    appendRecallEvent(makeRecallEvent('review_reply', now, { meta: { batch: summary.count } }));
    setDoneReply('');
    setDoneReplied(true);
  }, [doneReply, now, onCreate, summary.count]);

  const jump = useCallback(
    (target: number) => {
      if (target < 0 || target >= chosen.length || target === index) return;
      setDirection(target > index ? 'next' : 'prev');
      setIndex(target);
      scrollToStage();
    },
    [chosen.length, index, scrollToStage],
  );

  const shuffle = useCallback(() => {
    setIndex(0);
    setFinished(false);
    setDirection('none');
    setSalt(bumpReviewSalt(date));
    scrollToStage();
  }, [date, scrollToStage]);

  const replay = useCallback(() => {
    setIndex(0);
    setFinished(false);
    setDirection('none');
    setDoneReply('');
    setDoneReplied(false);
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
      if (target?.closest('.annot')) return;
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
  /** 只在「一点可看的都没有」时给出路：还有笔记只是没到日子（等待期）不催、不提供按钮 */
  const emptyOut = emptyInfo.total === 0;
  // 范围内没有、库里有：先给「看全部笔记」清掉范围；库里本来就是空的：只给「去写一条」
  const canClearScope = emptyOut && prefs.scopeTag !== null && notes.length > 0;
  const clearScope = () => writeReviewPrefs({ ...readReviewPrefs(), scopeTag: null });

  return (
    <div className="review-page pb-10">
      <div className="page-head">
        <div className="page-head-main">
          <p className="page-kicker">{RECALL_KICKERS.review}</p>
          <h1 className="page-title">{COPY.reviewTitle}</h1>
          <p className="page-sub tabular">
            {date} · {reviewSubtitle(prefs.minAgeDays, prefs.count)}
            {prefs.scopeTag ? ` · #${prefs.scopeTag}` : ''}
          </p>
        </div>
      </div>

      <div ref={stageRef} className="review-stage-wrap">
        {chosen.length === 0 ? (
          <div className="paper-empty">
            <p className="empty-state">{emptyTitle}</p>
            {emptyHint && <p className="empty-state-hint">{emptyHint}</p>}
            {emptyOut && (
              <div className="paper-empty-actions">
                {canClearScope && (
                  <button type="button" className="btn btn-primary" onClick={clearScope}>
                    {COPY.reviewEmptyAll}
                  </button>
                )}
                <button type="button" className={`btn ${canClearScope ? 'btn-line' : 'btn-primary'}`} onClick={onWrite}>
                  {COPY.emptyWriteAction}
                </button>
              </div>
            )}
          </div>
        ) : finished ? (
          <section ref={doneRef} tabIndex={-1} className="paper-sheet review-done outline-none" aria-label={COPY.reviewDoneTitle}>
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
            <div className="review-done-reply">
              {doneReplied ? (
                <p className="review-done-reply-done" role="status">
                  {COPY.reviewDoneReplyDone}
                </p>
              ) : (
                <>
                  <label className="review-done-reply-title" htmlFor="review-done-reply-input">
                    {COPY.reviewDoneReplyTitle}
                  </label>
                  <textarea
                    id="review-done-reply-input"
                    className="review-reply-input"
                    rows={2}
                    value={doneReply}
                    placeholder={COPY.reviewReplyPlaceholder}
                    onChange={(e) => setDoneReply(e.target.value)}
                  />
                  <div className="review-done-reply-actions">
                    <button
                      type="button"
                      className="btn btn-line btn-sm"
                      disabled={doneReply.trim().length === 0}
                      onClick={submitDoneReply}
                    >
                      {COPY.reviewReplySubmit}
                    </button>
                  </div>
                </>
              )}
            </div>
            <p className="review-done-next">{COPY.reviewDoneNext}</p>
          </section>
        ) : current ? (
          <ReviewStage
            note={current}
            now={now}
            index={index}
            total={chosen.length}
            direction={direction}
            onPrev={goPrev}
            onNext={goNext}
            onSkip={skip}
            onReply={reply}
            oldQuestion={currentQuestion?.text ?? null}
            onJump={jump}
            onLocate={onLocate}
            onTag={actions.onTag}
          />
        ) : null}
      </div>
    </div>
  );
}