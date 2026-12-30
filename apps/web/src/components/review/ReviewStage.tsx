import { useEffect, useRef, useState, type TouchEvent } from 'react';
import {
  COPY,
  reviewAgeText,
  reviewCharsLabel,
  reviewProgressLabel,
  reviewReasonAbsence,
  reviewReasonWeeklyTag,
  tagLinkTitle,
} from '../../design/copy.ts';
import { reviewAgeDays } from '../../domain/review/reviewSession.ts';
import type { ReviewReason } from '../../domain/review/reviewReason.ts';
import { formatFullDate, splitCardTags, type NoteView } from '../../domain/notes/view.ts';
import { richVisibleLength } from '../../domain/rich/richText.ts';
import { AttachmentGrid } from '../notes/AttachmentGrid.tsx';
import { AnnotationEntry } from './AnnotationEntry.tsx';
import { IconArrowLeft, IconArrowRight, IconCheck } from '../icons/Icon.tsx';
import { RichContent } from '../rich/RichContent.tsx';

export type ReviewDirection = 'next' | 'prev' | 'none';

interface Props {
  note: NoteView;
  now: number;
  index: number;
  total: number;
  direction: ReviewDirection;
  onPrev: () => void;
  onNext: () => void;
  /** 写一句回应：由上层落成带 @ 提及的新笔记并记为已回顾 */
  onReply: (text: string) => void;
  /** 为什么是这张卡（M173-04）：未回应的一问 / N 天没见 / 和本周某标签相邻；上层判定，可能没有 */
  reason?: ReviewReason | null;
  onJump: (index: number) => void;
  onLocate: (id: string) => void;
  onTag: (name: string) => void;
}

const SWIPE_MIN = 56;
const SWIPE_LOCK = 10;

interface SwipeStart {
  x: number;
  y: number;
  axis: 'h' | 'v' | null;
}

/** 每日回顾舞台（M14-01）：一次只读一张旧笔记 —— 年龄、全文、进度点、翻页与跟手滑动 */
export function ReviewStage({
  note,
  now,
  index,
  total,
  direction,
  onPrev,
  onNext,
  onReply,
  reason,
  onJump,
  onLocate,
  onTag,
}: Props) {
  const touch = useRef<SwipeStart | null>(null);
  const cardRef = useRef<HTMLElement>(null);
  const replyRef = useRef<HTMLTextAreaElement>(null);
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
  const { body, tags } = splitCardTags(note.content);
  const ageDays = reviewAgeDays(note.createdAt, now);
  const trimmedReply = replyText.trim();
  const isLast = index === total - 1;
  /** 牌堆：当前卡下面还压着几张（最多露两层纸边），翻到最后一张时露出消失 */
  const stack = Math.min(2, total - index - 1);

  // 翻到另一张时收起未提交的回应草稿，避免把对上一张的回应写给下一张
  useEffect(() => {
    setReplyOpen(false);
    setReplyText('');
  }, [note.id]);

  // 展开回应框即聚焦（先聚焦再滚到可见）：点开就能直接打字，不必再点一次输入框
  useEffect(() => {
    if (!replyOpen) return;
    const el = replyRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'nearest' });
  }, [replyOpen]);

  const submitReply = () => {
    if (trimmedReply.length === 0) return;
    onReply(trimmedReply);
  };

  const setCardShift = (dx: number) => {
    const el = cardRef.current;
    if (!el) return;
    el.style.transition = 'none';
    el.style.transform = `translateX(${dx}px)`;
  };

  const snapBack = () => {
    const el = cardRef.current;
    if (!el) return;
    el.style.transition = 'transform 200ms var(--ease)';
    el.style.transform = '';
    el.addEventListener(
      'transitionend',
      () => {
        el.style.transition = '';
      },
      { once: true },
    );
  };

  const releaseCard = () => {
    const el = cardRef.current;
    if (!el) return;
    el.style.transition = '';
    el.style.transform = '';
  };

  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    if (!t || e.touches.length > 1 || window.getSelection()?.toString()) {
      touch.current = null;
      return;
    }
    touch.current = { x: t.clientX, y: t.clientY, axis: null };
    releaseCard();
  };

  const onTouchMove = (e: TouchEvent) => {
    const start = touch.current;
    const t = e.touches[0];
    if (!start || !t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (start.axis === null) {
      if (Math.abs(dx) < SWIPE_LOCK && Math.abs(dy) < SWIPE_LOCK) return;
      start.axis = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v';
    }
    if (start.axis !== 'h') return;
    // 第一张继续向右拉时加阻尼，给出「到头了」的手感
    const shift = dx > 0 && index === 0 ? dx * 0.25 : dx;
    setCardShift(shift);
  };

  const onTouchEnd = (e: TouchEvent) => {
    const start = touch.current;
    touch.current = null;
    const t = e.changedTouches[0];
    if (!start || !t || start.axis !== 'h') return;
    const dx = t.clientX - start.x;
    // 正在划选文字时不翻页
    if (window.getSelection()?.toString()) {
      snapBack();
      return;
    }
    if (Math.abs(dx) < SWIPE_MIN) {
      snapBack();
      return;
    }
    if (dx < 0) {
      releaseCard();
      onNext();
    } else if (index > 0) {
      releaseCard();
      onPrev();
    } else {
      snapBack();
    }
  };

  const onTouchCancel = () => {
    if (!touch.current) return;
    touch.current = null;
    snapBack();
  };

  return (
    <section
      className="review-stage"
      aria-label={COPY.reviewStageLabel}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchCancel}
    >
      <div className="review-bar">
        <span
          className="review-progress tabular"
          role="status"
          aria-live="polite"
          aria-label={reviewProgressLabel(index, total)}
        >
          {String(index + 1).padStart(2, '0')}
          <span aria-hidden="true"> / </span>
          {String(total).padStart(2, '0')}
        </span>
        <div className="review-dots">
          {Array.from({ length: total }, (_, i) => (
            <button
              key={i}
              type="button"
              className={`review-dot${i === index ? ' is-current' : ''}${i < index ? ' is-seen' : ''}`}
              aria-label={reviewProgressLabel(i, total)}
              aria-current={i === index ? 'step' : undefined}
              onClick={() => onJump(i)}
            />
          ))}
        </div>
      </div>

      <div className="review-deck" data-stack={stack}>
        <button
          type="button"
          className="review-nav review-nav-prev"
          aria-label={COPY.reviewPrev}
          title={COPY.reviewPrev}
          onClick={onPrev}
          disabled={index === 0}
        >
          <IconArrowLeft size={18} />
        </button>

        <div className="review-deck-sheet">
          <article
            key={note.id}
            ref={cardRef}
            className={`paper-sheet review-card${direction === 'none' ? ' animate-in' : ` is-${direction}`}`}
          >
            <header className="review-card-head">
              <div className="review-age">
                <span className="review-age-main">{reviewAgeText(ageDays)}</span>
                <time className="review-age-date tabular" dateTime={new Date(note.createdAt).toISOString()}>
                  {formatFullDate(note.createdAt)}
                </time>
              </div>
              <span className="review-chars tabular">{reviewCharsLabel(richVisibleLength(note.content))}</span>
            </header>

            {reason && (
              <p className={`review-reason${reason.kind === 'question' ? ' is-question' : ''}`}>
                <span className="review-reason-mark" aria-hidden="true" />
                <span className="review-reason-text">
                  {reason.kind === 'question' && (
                    <>
                      {COPY.reviewOldQuestionPrefix}
                      <span className="review-reason-quote">{reason.text}</span>
                    </>
                  )}
                  {reason.kind === 'absence' && reviewReasonAbsence(reason.days)}
                  {reason.kind === 'weeklyTag' && reviewReasonWeeklyTag(reason.tag)}
                </span>
              </p>
            )}

            {tags.length > 0 && (
              <div className="memo-tags">
                {tags.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    className="tag-inline"
                    title={tagLinkTitle(t.name)}
                    onClick={() => onTag(t.name)}
                  >
                    {t.text}
                  </button>
                ))}
              </div>
            )}

            {body.length > 0 && (
              <div className="review-body memo-content">
                <RichContent content={body} />
              </div>
            )}
            {note.attachmentIds.length > 0 && <AttachmentGrid ids={note.attachmentIds} />}

            <footer className="review-card-foot">
              <button type="button" className="btn btn-text btn-sm -ml-2" onClick={() => onLocate(note.id)}>
                {COPY.reviewLocate}
                <IconArrowRight size={13} />
              </button>
              <button
                type="button"
                className="btn btn-text btn-sm -mr-2"
                aria-expanded={replyOpen}
                onClick={() => setReplyOpen((open) => !open)}
              >
                {replyOpen ? COPY.reviewReplyCancel : COPY.reviewReply}
              </button>
            </footer>
          </article>
        </div>

        <button
          type="button"
          className="review-nav review-nav-next"
          aria-label={isLast ? COPY.reviewFinish : COPY.reviewNext}
          title={isLast ? COPY.reviewFinish : COPY.reviewNext}
          onClick={onNext}
        >
          {isLast ? <IconCheck size={18} /> : <IconArrowRight size={18} />}
        </button>
      </div>

      {replyOpen && (
        <div className="review-reply">
          <textarea
            ref={replyRef}
            className="review-reply-input"
            rows={2}
            value={replyText}
            placeholder={COPY.reviewReplyPlaceholder}
            aria-label={COPY.reviewReplyPlaceholder}
            onChange={(e) => setReplyText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submitReply();
              }
            }}
          />
          <div className="review-reply-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={trimmedReply.length === 0}
              onClick={submitReply}
            >
              {COPY.reviewReplySubmit}
            </button>
            <button
              type="button"
              className="btn btn-text btn-sm"
              onClick={() => {
                setReplyOpen(false);
                setReplyText('');
              }}
            >
              {COPY.reviewReplyCancel}
            </button>
          </div>
        </div>
      )}

      {/* 回顾入口（ADR-0033 · M55-02）：收起只占一行小字按钮，点开才按需批注；不自动发请求 */}
      <AnnotationEntry input={{ noteId: note.id, content: note.content, ageDays }} now={now} className="review-annot" />
    </section>
  );
}
