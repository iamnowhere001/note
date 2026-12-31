/** 每日回顾页头下的「问句信箱」（M173-06 / 提案 D）：收起一行，展开是未答问题与今日一问；点一句就地写回应 */
import { useEffect, useId, useRef, useState } from 'react';
import { COPY, INBOX_COPY, inboxCountLabel, inboxMoreLabel } from '../../design/copy.ts';
import { IconChevron } from '../icons/Icon.tsx';
import type { InboxItem, InboxSource } from '../../domain/recall/questionInbox.ts';

interface Props {
  items: InboxItem[];
  /** 去重后的未答总数（可大于 items.length：信箱最多展开一批） */
  openCount: number;
  /** 写一句回应：落成新笔记（有原卡的带 @提及），并把该问句标为已回应 */
  onReply: (item: InboxItem, text: string) => void;
  /** 今日一问「去输入台写」：把问题带到首页输入台 */
  onPrefill: (question: string) => void;
}

const SOURCE_LABEL_KEYS: Record<InboxSource, 'sourceMemo' | 'sourceAnnotation' | 'sourceWeekly' | 'sourceDaily'> = {
  memo: 'sourceMemo',
  annotation: 'sourceAnnotation',
  weekly: 'sourceWeekly',
  daily: 'sourceDaily',
};

export function QuestionInbox({ items, openCount, onReply, onPrefill }: Props) {
  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [replied, setReplied] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const panelId = useId();

  // 写过的问句（或换了一批）从列表消失：收起它留下的回应框与草稿
  useEffect(() => {
    if (activeId !== null && !items.some((it) => it.id === activeId)) {
      setActiveId(null);
      setDraft('');
    }
  }, [items, activeId]);

  // 展开回应框即聚焦：点开就能直接打字
  useEffect(() => {
    if (activeId === null) return;
    const el = inputRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'nearest' });
  }, [activeId]);

  const toggleOpen = () => {
    setOpen((v) => !v);
    setActiveId(null);
    setDraft('');
    setReplied(false);
  };

  const toggleItem = (item: InboxItem) => {
    if (activeId === item.id) {
      setActiveId(null);
      setDraft('');
      return;
    }
    setActiveId(item.id);
    setDraft('');
    setReplied(false);
  };

  const closeReply = () => {
    setActiveId(null);
    setDraft('');
  };

  const submit = (item: InboxItem) => {
    const text = draft.trim();
    if (text.length === 0) return;
    onReply(item, text);
    setActiveId(null);
    setDraft('');
    setReplied(true);
  };

  return (
    <section className={`question-inbox${open ? ' is-open' : ''}`} aria-label={INBOX_COPY.label}>
      <button type="button" className="inbox-toggle" aria-expanded={open} aria-controls={panelId} onClick={toggleOpen}>
        <span className="inbox-mark" aria-hidden="true" />
        <span className="inbox-title">{INBOX_COPY.title}</span>
        {openCount > 0 && <span className="inbox-count tabular">{inboxCountLabel(openCount)}</span>}
        <IconChevron size={12} className="inbox-chevron" />
      </button>
      {open && (
        <div id={panelId} className="inbox-panel">
          {items.length === 0 ? (
            <p className="inbox-empty">{INBOX_COPY.empty}</p>
          ) : (
            <ul className="inbox-list">
              {items.map((item) => {
                const isActive = item.id === activeId;
                return (
                  <li key={item.id} className={`inbox-item${isActive ? ' is-active' : ''}`}>
                    <button
                      type="button"
                      className="inbox-question"
                      aria-expanded={isActive}
                      onClick={() => toggleItem(item)}
                    >
                      <span className={`inbox-source is-${item.source}`}>
                        {INBOX_COPY[SOURCE_LABEL_KEYS[item.source]]}
                      </span>
                      <span className="inbox-text">{item.text}</span>
                    </button>
                    {isActive && (
                      <div className="inbox-reply">
                        <textarea
                          ref={inputRef}
                          className="inbox-input"
                          rows={2}
                          value={draft}
                          placeholder={COPY.reviewReplyPlaceholder}
                          aria-label={COPY.reviewReplyPlaceholder}
                          onChange={(e) => setDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                              e.preventDefault();
                              submit(item);
                            }
                          }}
                        />
                        <div className="inbox-reply-actions">
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={draft.trim().length === 0}
                            onClick={() => submit(item)}
                          >
                            {COPY.reviewReplySubmit}
                          </button>
                          {item.source === 'daily' && (
                            <button type="button" className="btn btn-text btn-sm" onClick={() => onPrefill(item.text)}>
                              {INBOX_COPY.prefill}
                            </button>
                          )}
                          <button type="button" className="btn btn-text btn-sm" onClick={closeReply}>
                            {COPY.reviewReplyCancel}
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {openCount > items.length && <p className="inbox-more">{inboxMoreLabel(openCount - items.length)}</p>}
          {replied && (
            <p className="inbox-done" role="status">
              {INBOX_COPY.replied}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
