import { useEffect, useRef, useState, type ReactNode } from 'react';
import { parseTags, type TagRef } from '@note/core';
import { COPY } from '../copy.ts';
import { formatFullDate, formatTime, type NoteView } from '../view.ts';

const URL_RE = /https?:\/\/[^\s<>"'）】]+/g;
const LONG_LINE_THRESHOLD = 12;

function linkify(text: string, keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  URL_RE.lastIndex = 0;
  let i = 0;
  while ((m = URL_RE.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const href = m[0];
    out.push(
      <a
        key={`${keyPrefix}-l${i}`}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="break-all text-[var(--accent)] underline decoration-[var(--accent)]/40 underline-offset-2 hover:decoration-[var(--accent)]"
      >
        {href}
      </a>,
    );
    last = m.index + href.length;
    i += 1;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** 渲染正文：URL 变安全链接（仅 http/https），标签为强调色文字（不套胶囊底色），点击进入标签页 */
function RichContent({ content, onTag }: { content: string; onTag: (tag: string) => void }) {
  const tags: TagRef[] = parseTags(content);
  const parts: ReactNode[] = [];
  let pos = 0;
  tags.forEach((tag, idx) => {
    if (tag.start > pos) parts.push(...linkify(content.slice(pos, tag.start), `t${idx}`));
    parts.push(
      <button
        key={`tag-${idx}-${tag.start}`}
        type="button"
        onClick={() => onTag(tag.name)}
        className="inline cursor-pointer bg-transparent p-0 text-[var(--accent)] hover:underline hover:decoration-[var(--accent)]/50 hover:underline-offset-2"
        title={`查看标签 #${tag.name}`}
      >
        {tag.text}
      </button>,
    );
    pos = tag.end;
  });
  if (pos < content.length) parts.push(...linkify(content.slice(pos), 'tail'));
  return <>{parts}</>;
}

interface MemoCardProps {
  note: NoteView;
  now: number;
  onPin: (id: string) => void;
  onEdit: (id: string, content: string) => void;
  onDelete: (id: string) => void;
  onTag: (name: string) => void;
  onRestore?: (id: string) => void;
  onDeleteForever?: (id: string) => void;
  trashMode?: boolean;
  showDate?: boolean;
}

export function MemoCard({ note, onPin, onEdit, onDelete, onTag, onRestore, onDeleteForever, trashMode }: MemoCardProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note.content);
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const editRef = useRef<HTMLTextAreaElement>(null);
  const composingRef = useRef(false);

  useEffect(() => {
    if (editing) {
      const el = editRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    }
  }, [editing]);

  const startEdit = () => {
    setDraft(note.content);
    setEditing(true);
  };
  const saveEdit = () => {
    const next = draft.trim();
    if (next.length > 0 && next !== note.content) onEdit(note.id, next);
    setEditing(false);
  };
  const cancelEdit = () => setEditing(false);

  const tooLong = draft.length > 10000;
  const lineCount = note.content.split('\n').length + Math.floor(note.content.length / 42);
  const collapsible = !editing && lineCount > LONG_LINE_THRESHOLD;

  const copyLink = async () => {
    const url = `${location.origin}${location.pathname}#/note/${note.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch {
      setCopied(false);
    }
  };

  const btn =
    'rounded-[8px] px-2 py-[2px] text-[12px] text-[var(--ink-muted)] hover:bg-[var(--accent-soft)] hover:text-[var(--ink)] min-h-[28px]';

  return (
    <li className="group relative border-b border-[var(--line)] py-5" data-note-id={note.id}>
      <div className="mb-1 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[12px] leading-[1.4] text-[var(--ink-muted)]">
          <time className="tabular" dateTime={new Date(note.createdAt).toISOString()} title={formatFullDate(note.createdAt)}>
            {formatTime(note.createdAt)}
          </time>
          {note.pinned && !trashMode && <span className="text-[var(--accent)]">置顶</span>}
          {note.conflictOf && <span className="rounded-[6px] bg-[var(--accent-soft)] px-1.5 text-[var(--accent)]">冲突副本</span>}
          {note.deletedAt !== null && <span>已删除</span>}
        </div>
        <div
          className={`flex items-center gap-1 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 ${
            editing ? 'md:opacity-100' : ''
          }`}
        >
          {trashMode ? (
            <>
              <button type="button" className={btn} onClick={() => onRestore?.(note.id)}>
                {COPY.restore}
              </button>
              {onDeleteForever && (
                <button
                  type="button"
                  className={`${btn} text-[var(--danger)]`}
                  onClick={() => {
                    if (window.confirm(COPY.confirmDeleteForever)) onDeleteForever(note.id);
                  }}
                >
                  {COPY.deleteForever}
                </button>
              )}
            </>
          ) : editing ? (
            <>
              <button type="button" className={`${btn} text-[var(--accent)]`} onClick={saveEdit} disabled={tooLong || draft.trim().length === 0}>
                {COPY.save}
              </button>
              <button type="button" className={btn} onClick={cancelEdit}>
                {COPY.cancel}
              </button>
            </>
          ) : (
            <>
              <button type="button" className={btn} onClick={() => onPin(note.id)}>
                {note.pinned ? COPY.unpin : COPY.pin}
              </button>
              <button type="button" className={btn} onClick={startEdit}>
                {COPY.edit}
              </button>
              <button type="button" className={btn} onClick={() => onDelete(note.id)}>
                {COPY.deleteNote}
              </button>
              <button type="button" className={btn} onClick={copyLink}>
                {copied ? '已复制' : COPY.copyLink}
              </button>
            </>
          )}
        </div>
      </div>

      {editing ? (
        <div>
          <textarea
            ref={editRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onCompositionStart={() => {
              composingRef.current = true;
            }}
            onCompositionEnd={() => {
              composingRef.current = false;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                cancelEdit();
              } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !composingRef.current && !e.nativeEvent.isComposing) {
                e.preventDefault();
                saveEdit();
              }
            }}
            rows={Math.min(12, Math.max(2, draft.split('\n').length))}
            aria-label="编辑卡片"
            className="memo-content w-full resize-y rounded-[10px] border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-2 text-[16px] leading-[1.8] text-[var(--ink)] outline-none"
          />
          <div className="mt-1 flex justify-between text-[12px] text-[var(--ink-muted)]">
            <span>{COPY.editHint}</span>
            {tooLong && <span className="text-[var(--danger)]">正文最多 10000 字</span>}
          </div>
        </div>
      ) : (
        <div className="memo-content max-w-[680px] text-[16px] leading-[1.8] text-[var(--ink)]" onDoubleClick={startEdit}>
          <div className={collapsible && !expanded ? 'clamp-12' : undefined}>
            <RichContent content={note.content} onTag={(name) => onTag(name)} />
          </div>
          {collapsible && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="mt-1 text-[13px] text-[var(--ink-muted)] hover:text-[var(--accent)]"
            >
              {expanded ? '收起' : '展开'}
            </button>
          )}
        </div>
      )}
    </li>
  );
}

interface ListProps {
  pinned: NoteView[];
  timeline: NoteView[];
  groups: Array<{ key: string; label: string; notes: NoteView[] }>;
  now: number;
  onPin: (id: string) => void;
  onEdit: (id: string, content: string) => void;
  onDelete: (id: string) => void;
  onTag: (name: string) => void;
}

export function MemoList({ pinned, timeline, groups, now, onPin, onEdit, onDelete, onTag }: ListProps) {
  const shared = { now, onPin, onEdit, onDelete, onTag };
  return (
    <div>
      {pinned.length > 0 && (
        <section aria-label={COPY.pinnedTitle} className="mb-2">
          <h2 className="pt-5 text-[13px] font-medium tracking-wide text-[var(--ink-muted)]">{COPY.pinnedTitle}</h2>
          <ul className="mt-1">
            {pinned.map((n) => (
              <MemoCard key={n.id} note={n} {...shared} />
            ))}
          </ul>
        </section>
      )}
      {timeline.length === 0 && pinned.length === 0 ? (
        <p className="py-10 text-[15px] text-[var(--ink-muted)]" />
      ) : (
        groups.map((g) => (
          <section key={g.key} aria-label={g.label}>
            <h2 className="sticky top-0 z-10 bg-[var(--bg)]/95 pt-5 pb-1 text-[13px] font-medium tracking-wide text-[var(--ink-muted)] backdrop-blur-sm">
              {g.label}
            </h2>
            <ul>
              {g.notes.map((n) => (
                <MemoCard key={n.id} note={n} {...shared} />
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
