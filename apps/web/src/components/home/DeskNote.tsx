/** 首页「桌边旧笺」（M173-05 / 提案 B）：输入台下方一条可收起的旧卡窄笺，纯本机确定性选卡，不推送、不红点、不联网 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { COPY, deskAgeLabel } from '../../design/copy.ts';
import { DESK_COPY } from '../../design/deskCopy.ts';
import { appendRecallEvent, makeRecallEvent } from '../../domain/recall/events.ts';
import { buildReviewReply, reviewAgeDays } from '../../domain/review/reviewSession.ts';
import { deskNoteExcerpt, deskNotePool, pickDeskNote } from '../../domain/home/deskNote.ts';
import {
  bumpDeskSalt,
  hideDeskToday,
  isDeskHidden,
  readDeskEnabled,
  readDeskSalt,
  subscribeDeskEnabled,
} from '../../domain/home/deskNotePrefs.ts';
import { splitCardTags, type NoteView } from '../../domain/notes/view.ts';

interface Props {
  /** 当前可见笔记（未删除、未封存） */
  notes: NoteView[];
  now: number;
  /** 今天本地日期 YYYY-MM-DD（选池与「收起今日」都按它） */
  date: string;
  /** 写一句：落成一条新的本机笔记（带原卡 @提及） */
  onCreate: (content: string, attachmentIds?: string[]) => void;
  /** 读一读：打开原卡 */
  onLocate: (id: string) => void;
}

export function DeskNote({ notes, now, date, onCreate, onLocate }: Props) {
  const [enabled, setEnabled] = useState(() => readDeskEnabled());
  const [hidden, setHidden] = useState(() => isDeskHidden(date));
  const [salt, setSalt] = useState(() => readDeskSalt(date));
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replied, setReplied] = useState(false);
  const replyRef = useRef<HTMLTextAreaElement>(null);

  // 设置弹窗改「桌边旧笺」开关时，首页未卸载也要立即隐藏 / 出现
  useEffect(() => subscribeDeskEnabled(() => setEnabled(readDeskEnabled())), []);

  // 跨过午夜：收起与盐值都按新的一天重新读
  useEffect(() => {
    setHidden(isDeskHidden(date));
    setSalt(readDeskSalt(date));
  }, [date]);

  const pool = useMemo(() => deskNotePool(notes, date), [notes, date]);
  const pick = useMemo(() => pickDeskNote(pool, salt), [pool, salt]);
  const note = useMemo(() => (pick ? (notes.find((n) => n.id === pick.id) ?? null) : null), [pick, notes]);
  const noteId = note?.id ?? null;

  // 换到另一张（换一张 / 跨天）：收起未提交的回应草稿与上一张的「已记下」
  useEffect(() => {
    setReplyOpen(false);
    setReplyText('');
    setReplied(false);
  }, [noteId]);

  // 展开回应框即聚焦：点开就能直接打字
  useEffect(() => {
    if (!replyOpen) return;
    const el = replyRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'nearest' });
  }, [replyOpen]);

  const read = useCallback(() => {
    if (!note) return;
    appendRecallEvent(makeRecallEvent('desk_open', now, { noteId: note.id }));
    onLocate(note.id);
  }, [note, now, onLocate]);

  const shuffle = useCallback(() => {
    setSalt(bumpDeskSalt(date));
  }, [date]);

  const hide = useCallback(() => {
    hideDeskToday(date);
    setHidden(true);
  }, [date]);

  const closeReply = useCallback(() => {
    setReplyOpen(false);
    setReplyText('');
  }, []);

  const submitReply = useCallback(() => {
    if (!note) return;
    const text = replyText.trim();
    if (text.length === 0) return;
    const content = buildReviewReply(note, text);
    if (content.length === 0) return;
    onCreate(content);
    appendRecallEvent(makeRecallEvent('desk_reply', now, { noteId: note.id }));
    setReplyText('');
    setReplyOpen(false);
    setReplied(true);
  }, [note, now, onCreate, replyText]);

  if (!enabled || hidden || !note) return null;

  const tags = splitCardTags(note.content).tags;
  const tag = tags[0]?.name ?? null;
  const canShuffle = pool.length > 1;
  const trimmed = replyText.trim();

  return (
    <section className="desk-note" aria-label={DESK_COPY.label}>
      <div className="desk-note-head">
        <p className="desk-note-meta">
          <span className="desk-note-mark" aria-hidden="true" />
          <span className="desk-note-age">{deskAgeLabel(reviewAgeDays(note.createdAt, now))}</span>
          {tag && (
            <>
              <span className="desk-note-dot" aria-hidden="true">
                ·
              </span>
              <span className="desk-note-tag">#{tag}</span>
            </>
          )}
        </p>
        <div className="desk-note-actions">
          <button type="button" className="btn btn-text btn-sm desk-note-act is-strong" onClick={read}>
            {DESK_COPY.read}
          </button>
          <button
            type="button"
            className="btn btn-text btn-sm desk-note-act"
            aria-expanded={replyOpen}
            onClick={() => (replyOpen ? closeReply() : setReplyOpen(true))}
          >
            {DESK_COPY.reply}
          </button>
          {canShuffle && (
            <button type="button" className="btn btn-text btn-sm desk-note-act" onClick={shuffle}>
              {DESK_COPY.shuffle}
            </button>
          )}
          <button type="button" className="btn btn-text btn-sm desk-note-act is-quiet" onClick={hide}>
            {DESK_COPY.hide}
          </button>
        </div>
      </div>
      <p className="desk-note-body">{deskNoteExcerpt(note.content)}</p>
      {replyOpen && (
        <div className="desk-note-reply">
          <textarea
            ref={replyRef}
            className="desk-note-input"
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
          <div className="desk-note-reply-actions">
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
        <p className="desk-note-done" role="status">
          {DESK_COPY.replyDone}
        </p>
      )}
    </section>
  );
}
