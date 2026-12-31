/** 搜索零结果「翻一张旧笺」（M173-03 / 提案 E）：在约束内确定性抽一张旧卡，就地读一读 / 写一句 / 换一张 */
import { useEffect, useRef, useState } from 'react';
import { COPY, deskAgeLabel, SEARCH_OLD_COPY, searchTagChip } from '../../design/copy.ts';
import { deskNoteExcerpt } from '../../domain/home/deskNote.ts';
import { splitCardTags, type NoteView } from '../../domain/notes/view.ts';
import { buildReviewReply, reviewAgeDays } from '../../domain/review/reviewSession.ts';

interface Props {
  note: NoteView;
  now: number;
  /** 约束内可翻的旧笺张数（> 1 才显示「换一张」） */
  count: number;
  onShuffle: () => void;
  onOpen: (id: string) => void;
  /** 写一句：落成一条带原卡 @提及的新笔记 */
  onReply: (content: string) => void;
}

export function SearchOldNote({ note, now, count, onShuffle, onOpen, onReply }: Props) {
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replied, setReplied] = useState(false);
  const replyRef = useRef<HTMLTextAreaElement>(null);
  const sectionRef = useRef<HTMLElement>(null);

  // 换到另一张：收起未提交的回应草稿与上一张的「已记下」；窄屏浮层里把整张旧笺滚进可视区
  useEffect(() => {
    setReplyOpen(false);
    setReplyText('');
    setReplied(false);
    sectionRef.current?.scrollIntoView({ block: 'nearest' });
  }, [note.id]);

  useEffect(() => {
    if (!replyOpen) return;
    const el = replyRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'nearest' });
  }, [replyOpen]);

  const closeReply = () => {
    setReplyOpen(false);
    setReplyText('');
  };

  const submitReply = () => {
    const text = replyText.trim();
    if (text.length === 0) return;
    const content = buildReviewReply(note, text);
    if (content.length === 0) return;
    onReply(content);
    setReplyText('');
    setReplyOpen(false);
    setReplied(true);
  };

  const tags = splitCardTags(note.content).tags;
  const tag = tags[0]?.name ?? null;
  const trimmed = replyText.trim();

  return (
    <section ref={sectionRef} className="search-old-note" aria-label={SEARCH_OLD_COPY.label}>
      <div className="search-old-head">
        <p className="search-old-meta">
          <span className="search-old-mark" aria-hidden="true" />
          <span className="search-old-age">{deskAgeLabel(reviewAgeDays(note.createdAt, now))}</span>
          {tag && (
            <>
              <span className="search-old-dot" aria-hidden="true">
                ·
              </span>
              <span className="search-old-tag">{searchTagChip(tag)}</span>
            </>
          )}
        </p>
        <div className="search-old-actions">
          <button
            type="button"
            className="btn btn-text btn-sm search-old-act is-strong"
            onClick={() => onOpen(note.id)}
          >
            {SEARCH_OLD_COPY.read}
          </button>
          <button
            type="button"
            className="btn btn-text btn-sm search-old-act"
            aria-expanded={replyOpen}
            onClick={() => (replyOpen ? closeReply() : setReplyOpen(true))}
          >
            {SEARCH_OLD_COPY.reply}
          </button>
          {count > 1 && (
            <button type="button" className="btn btn-text btn-sm search-old-act" onClick={onShuffle}>
              {SEARCH_OLD_COPY.shuffle}
            </button>
          )}
        </div>
      </div>
      <p className="search-old-body">{deskNoteExcerpt(note.content)}</p>
      {replyOpen && (
        <div className="search-old-reply">
          <textarea
            ref={replyRef}
            className="search-old-input"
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
          <div className="search-old-reply-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={trimmed.length === 0}
              onClick={submitReply}
            >
              {COPY.reviewReplySubmit}
            </button>
            <button type="button" className="btn btn-text btn-sm" onClick={closeReply}>
              {COPY.reviewReplyCancel}
            </button>
          </div>
        </div>
      )}
      {replied && !replyOpen && (
        <p className="search-old-done" role="status">
          {SEARCH_OLD_COPY.replyDone}
        </p>
      )}
    </section>
  );
}
