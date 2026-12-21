import { useRef, type TouchEvent } from 'react';
import { COPY, reviewAgeText, reviewCharsLabel, reviewProgressLabel, tagLinkTitle } from '../design/copy.ts';
import { reviewAgeDays } from '../domain/review/reviewSession.ts';
import { formatFullDate, splitCardTags, type NoteView } from '../domain/notes/view.ts';
import { richVisibleLength } from '../domain/rich/richText.ts';
import { AttachmentGrid } from './AttachmentGrid.tsx';
import { IconArrowRight } from './Icon.tsx';
import { RichContent } from './rich/RichContent.tsx';

interface Props {
  note: NoteView;
  now: number;
  index: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
  onJump: (index: number) => void;
  onLocate: (id: string) => void;
  onTag: (name: string) => void;
}

const SWIPE_MIN = 56;

/** 每日回顾舞台（M14-01）：一次只读一张旧卡片 —— 年龄、全文、进度点、翻页与触屏滑动 */
export function ReviewStage({ note, now, index, total, onPrev, onNext, onJump, onLocate, onTag }: Props) {
  const touch = useRef<{ x: number; y: number } | null>(null);
  const { body, tags } = splitCardTags(note.content);
  const ageDays = reviewAgeDays(note.createdAt, now);

  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    touch.current = t ? { x: t.clientX, y: t.clientY } : null;
  };
  const onTouchEnd = (e: TouchEvent) => {
    const start = touch.current;
    touch.current = null;
    const t = e.changedTouches[0];
    if (!start || !t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    // 正在划选文字时不翻页
    if (window.getSelection()?.toString()) return;
    if (dx < 0) onNext();
    else onPrev();
  };

  return (
    <section className="review-stage" aria-label={COPY.reviewStageLabel} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <div className="review-bar">
        <span className="review-progress tabular" role="status" aria-live="polite" aria-label={reviewProgressLabel(index, total)}>
          {index + 1}
          <span aria-hidden="true"> / </span>
          {total}
        </span>
        <div className="flex items-center gap-0.5">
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

      <article key={note.id} className="review-card animate-in">
        <header className="review-card-head">
          <div className="review-age">
            <span className="review-age-main">{reviewAgeText(ageDays)}</span>
            <time className="review-age-date tabular" dateTime={new Date(note.createdAt).toISOString()}>
              {formatFullDate(note.createdAt)}
            </time>
          </div>
          <span className="review-chars tabular">{reviewCharsLabel(richVisibleLength(note.content))}</span>
        </header>

        {tags.length > 0 && (
          <div className="memo-tags">
            {tags.map((t) => (
              <button key={t.key} type="button" className="tag-inline" title={tagLinkTitle(t.name)} onClick={() => onTag(t.name)}>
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
        </footer>
      </article>

      <div className="review-controls">
        <button type="button" className="btn btn-line review-prev" onClick={onPrev} disabled={index === 0}>
          {COPY.reviewPrev}
        </button>
        <button type="button" className="btn btn-primary review-next" onClick={onNext}>
          {index === total - 1 ? COPY.reviewFinish : COPY.reviewNext}
        </button>
      </div>

      <p
        className="review-keys mt-3 text-center text-[11.5px] tracking-[0.08em] text-[var(--ink-muted)]"
        aria-hidden="true"
      >
        <kbd className="kbd">←</kbd> <kbd className="kbd">→</kbd> {COPY.reviewKeysHint}
      </p>
    </section>
  );
}