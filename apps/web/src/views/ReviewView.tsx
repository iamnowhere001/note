import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { COPY, reviewEmptyWait, reviewSubtitle } from '../design/copy.ts';
import { ReviewStage, type ReviewDirection } from '../components/review/ReviewStage.tsx';
import { ReviewDone } from '../components/review/ReviewDone.tsx';
import { QuestionInbox } from '../components/review/QuestionInbox.tsx';
import {
  bumpReviewSalt,
  markReviewDone,
  readReviewPrefs,
  readReviewSalt,
  readReviewedDates,
  recordReviewed,
  subscribeReviewPrefs,
  writeReviewPrefs,
  type ReviewPrefs,
} from '../domain/review/reviewPrefs.ts';
import { pickReviewIds } from '../domain/review/reviewRhythm.ts';
import {
  buildReviewReply,
  countBatchQuestions,
  countReencounters,
  reviewEmptyInfo,
  summarizeReview,
} from '../domain/review/reviewSession.ts';
import { reviewReasonFor, weeklyTagRanking, type ReviewReason } from '../domain/review/reviewReason.ts';
import { useLlmReady } from '../hooks/useLlm.ts';
import { useRecallQuestions } from '../hooks/useRecallQuestions.ts';
import { unansweredForNote, visibleQuestions } from '../domain/recall/questions.ts';
import {
  isDailyAnswered,
  markDailyAnswered,
  questionInboxView,
  type InboxItem,
} from '../domain/recall/questionInbox.ts';
import { appendRecallEvent, makeRecallEvent } from '../domain/recall/events.ts';
import { dateKey, filterReviewScope, startOfLocalDay, type NoteView } from '../domain/notes/view.ts';
import { statsDailyQuestion } from '../design/statsCopy.ts';
import { RECALL_KICKERS } from '../design/viewLazyCopy.ts';
import type { NoteActions } from '../types.ts';
import '../styles/views.css';
import '../styles/page.css';
import '../styles/review.css';
import '../styles/recall-lens.css';
import '../styles/question-inbox.css';

interface Props extends NoteActions {
  notes: NoteView[];
  now: number;
  userKey: string;
  onLocate: (id: string) => void;
  /** 空态「去写一条」：回首页输入台 */
  onWrite: () => void;
  /** 写一句回应 / 完成页写一句：落成一条新的本机笔记 */
  onCreate: (content: string, attachmentIds?: string[]) => void;
  /** 今日一问「去输入台写」：把问题预填进首页输入台 */
  onPrefill: (text: string) => void;
}

/** 每日回顾（v3.0 §3.6 / ADR-0009 / ADR-0039）：确定性选卡 + 一次一张的回顾舞台 + 明确回看动作（看过 / 跳过 / 回应） */
export function ReviewView({ notes, now, userKey, onLocate, onWrite, onCreate, onPrefill, ...actions }: Props) {
  // 选卡与汇总按「天」口径：分钟时钟只用于事件时间与相对时间展示，不再驱动选卡重算（M95-02）
  const dayNow = useMemo(() => startOfLocalDay(now), [now]);
  const date = dateKey(dayNow);
  const [prefs, setPrefs] = useState<ReviewPrefs>(() => readReviewPrefs());
  const [salt, setSalt] = useState(() => readReviewSalt(date));
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  const [direction, setDirection] = useState<ReviewDirection>('none');
  /** 这一遍里对卡片写下的回应句数（完成页「回应」格；再看一遍 / 换一批归零） */
  const [repliedCount, setRepliedCount] = useState(0);
  const [dailyAnswered, setDailyAnswered] = useState(() => isDailyAnswered(date));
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
    setRepliedCount(0);
    seenRef.current = new Set();
  }, [chosenKey]);

  // 问句台账（R8 / M173-06）：卡内问句始终收；模型来源（批注 / 周记）只在总开关开启时读，关掉后不读不显示
  const llmEnabled = useLlmReady();
  const { questions, answer: answerQuestion } = useRecallQuestions(notes, llmEnabled, chosenKey);

  // 今天的一问是否已回应（跨天重新读）
  useEffect(() => {
    setDailyAnswered(isDailyAnswered(date));
  }, [date]);

  // 问句信箱（M173-06 / 提案 D）：台账未答 + 今日一问同池，今日一问排最前
  const dailyQuestion = useMemo(() => statsDailyQuestion(dayNow), [dayNow]);
  const inbox = useMemo(
    () => questionInboxView({ ledger: questions, llmEnabled, now: dayNow, date, dailyQuestion, dailyAnswered }),
    [questions, llmEnabled, dayNow, date, dailyQuestion, dailyAnswered],
  );

  const current = chosen.length === 0 ? null : (chosen[Math.min(index, chosen.length - 1)] ?? null);
  const currentId = current?.id ?? null;
  const currentQuestion = currentId ? unansweredForNote(visibleQuestions(questions, llmEnabled), currentId) : null;
  const summary = useMemo(() => summarizeReview(chosen, dayNow), [chosen, dayNow]);

  // 来由（M173-04）：已回顾记录 + 问句台账 + 本周标签，纯本机确定性，只解释不参与选卡
  const reviewedDates = useMemo(() => readReviewedDates(), [chosenKey]);
  const weekTags = useMemo(() => weeklyTagRanking(notes, now, currentId), [notes, now, currentId]);
  const reason: ReviewReason | null = useMemo(() => {
    if (!current || !currentId) return null;
    return reviewReasonFor({
      note: current,
      today: date,
      reviewedDates: reviewedDates[currentId],
      openQuestion: currentQuestion?.text ?? null,
      weekTags,
    });
  }, [current, currentId, date, reviewedDates, currentQuestion, weekTags]);

  // 完成页关系小结：重遇（之前看过几张）/ 回应（这一遍写了几句，状态机）/ 问题（这批仍未回应的一问）
  const chosenIds = useMemo(() => chosen.map((n) => n.id), [chosen]);
  const reencounters = useMemo(
    () => countReencounters(chosenIds, reviewedDates, date),
    [chosenIds, reviewedDates, date],
  );
  const batchQuestions = useMemo(
    () => countBatchQuestions(chosenIds, questions, llmEnabled),
    [chosenIds, questions, llmEnabled],
  );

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

  /** 写一句回应：落成带原卡 @提及 的新笔记，并记为已看过 + 回应 */
  const reply = useCallback(
    (text: string) => {
      if (current === null) return;
      const content = buildReviewReply(current, text);
      if (content.length === 0) return;
      onCreate(content);
      setRepliedCount((n) => n + 1);
      markSeen(current.id);
      appendRecallEvent(makeRecallEvent('review_reply', now, { noteId: current.id }));
      if (currentQuestion) answerQuestion(currentQuestion.id, now);
      if (index >= chosen.length - 1) setFinished(true);
      else {
        setDirection('next');
        setIndex(index + 1);
      }
      scrollToStage();
    },
    [answerQuestion, chosen.length, current, currentQuestion, index, markSeen, now, onCreate, scrollToStage],
  );

  /** 信箱里点一句写回应：有原卡（卡里 / 批注）走 @提及，周记 / 今日一问落纯文本；今日一问记当天已答 */
  const answerInbox = useCallback(
    (item: InboxItem, text: string) => {
      const body = text.trim();
      if (body.length === 0) return;
      const target = item.noteId ? (notes.find((n) => n.id === item.noteId) ?? null) : null;
      const content = target ? buildReviewReply(target, body) : body;
      if (content.length === 0) return;
      onCreate(content);
      appendRecallEvent(
        makeRecallEvent('review_reply', now, target ? { noteId: target.id } : { meta: { source: item.source } }),
      );
      if (item.source === 'daily') {
        markDailyAnswered(date);
        setDailyAnswered(true);
      } else {
        answerQuestion(item.id, now);
      }
    },
    [answerQuestion, date, notes, now, onCreate],
  );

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
    setRepliedCount(0);
    setSalt(bumpReviewSalt(date));
    scrollToStage();
  }, [date, scrollToStage]);

  const replay = useCallback(() => {
    setIndex(0);
    setFinished(false);
    setDirection('none');
    setRepliedCount(0);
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

  const emptyInfo = useMemo(
    () => reviewEmptyInfo(candidates, prefs.minAgeDays, now),
    [candidates, prefs.minAgeDays, now],
  );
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

      <QuestionInbox items={inbox.items} openCount={inbox.openCount} onReply={answerInbox} onPrefill={onPrefill} />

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
          <ReviewDone
            sheetRef={doneRef}
            summary={summary}
            reencounters={reencounters}
            repliedCount={repliedCount}
            batchQuestions={batchQuestions}
            canShuffle={canShuffle}
            now={now}
            onTag={actions.onTag}
            onShuffle={shuffle}
            onReplay={replay}
            onCreate={onCreate}
          />
        ) : current ? (
          <ReviewStage
            note={current}
            now={now}
            index={index}
            total={chosen.length}
            direction={direction}
            onPrev={goPrev}
            onNext={goNext}
            onReply={reply}
            reason={reason}
            onJump={jump}
            onLocate={onLocate}
            onTag={actions.onTag}
          />
        ) : null}
      </div>
    </div>
  );
}
