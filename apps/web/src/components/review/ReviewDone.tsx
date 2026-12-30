import { useCallback, useState, type RefObject } from 'react';
import { COPY, reviewDoneSummary, tagLinkTitle } from '../../design/copy.ts';
import { IconBook, IconShuffle } from '../icons/Icon.tsx';
import { appendRecallEvent, makeRecallEvent } from '../../domain/recall/events.ts';
import type { ReviewSummary } from '../../domain/review/reviewSession.ts';

interface Props {
  sheetRef: RefObject<HTMLElement | null>;
  summary: ReviewSummary;
  /** 关系小结（M173-04）：这批复看里之前看过几张 / 写了几句回应 / 还有几问未答；零值不显示 */
  reencounters: number;
  repliedCount: number;
  batchQuestions: number;
  canShuffle: boolean;
  now: number;
  onTag: (name: string) => void;
  onShuffle: () => void;
  onReplay: () => void;
  /** 完成页写一句：落成一条新的本机笔记 */
  onCreate: (content: string) => void;
}

/** 今日回顾的完成页：概要句 + 关系小结 + 出自哪些标签 + 换一批 / 再看一遍 + 为这批写一句 */
export function ReviewDone({
  sheetRef,
  summary,
  reencounters,
  repliedCount,
  batchQuestions,
  canShuffle,
  now,
  onTag,
  onShuffle,
  onReplay,
  onCreate,
}: Props) {
  const [doneReply, setDoneReply] = useState('');
  const [doneReplied, setDoneReplied] = useState(false);
  const facts = [
    ...(reencounters > 0 ? [{ key: 'reencounter', label: COPY.reviewDoneReencounter, value: reencounters }] : []),
    ...(repliedCount > 0 ? [{ key: 'replied', label: COPY.reviewDoneReplied, value: repliedCount }] : []),
    ...(batchQuestions > 0 ? [{ key: 'questions', label: COPY.reviewDoneQuestions, value: batchQuestions }] : []),
  ];
  const submitDoneReply = useCallback(() => {
    const text = doneReply.trim();
    if (text.length === 0) return;
    onCreate(text);
    appendRecallEvent(makeRecallEvent('review_reply', now, { meta: { batch: summary.count } }));
    setDoneReply('');
    setDoneReplied(true);
  }, [doneReply, now, onCreate, summary.count]);

  return (
    <section
      ref={sheetRef}
      tabIndex={-1}
      className="paper-sheet review-done outline-none"
      aria-label={COPY.reviewDoneTitle}
    >
      <span className="review-done-mark" aria-hidden="true">
        <IconBook size={20} />
      </span>
      <h2 className="review-done-title">{COPY.reviewDoneTitle}</h2>
      <p className="review-done-summary tabular">
        {reviewDoneSummary(summary.count, summary.chars, summary.oldestDays)}
      </p>
      {facts.length > 0 && (
        <dl className="review-done-facts">
          {facts.map((fact) => (
            <div key={fact.key} className="review-done-fact">
              <dt>{fact.label}</dt>
              <dd className="tabular">{fact.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {summary.tags.length > 0 && (
        <div className="review-done-tags" role="group" aria-label={COPY.reviewDoneTags}>
          {summary.tags.map((t) => (
            <button
              key={t.key}
              type="button"
              className="tag-inline"
              title={tagLinkTitle(t.name)}
              onClick={() => onTag(t.name)}
            >
              #{t.name} <span className="tabular text-[11px] text-[var(--ink-muted)]">{t.count}</span>
            </button>
          ))}
        </div>
      )}
      <div className="review-done-actions">
        {canShuffle && (
          <button type="button" className="btn btn-primary" onClick={onShuffle}>
            <IconShuffle size={14} />
            {COPY.reviewShuffle}
          </button>
        )}
        <button type="button" className={canShuffle ? 'btn btn-line' : 'btn btn-primary'} onClick={onReplay}>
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
  );
}
