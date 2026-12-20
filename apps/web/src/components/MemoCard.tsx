import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { COPY, trashDaysLeftText } from '../design/copy.ts';
import { trashStatus } from '../domain/notes/trash.ts';
import { noteLink } from '../app/tauri.ts';
import { findRelated, getRelatedPool } from '../domain/notes/related.ts';
import { readRelatedEnabled, subscribeSmartPrefs } from '../domain/prefs/smartPrefs.ts';
import { formatCardTime, formatFullDate, splitCardTags, type NoteView } from '../domain/notes/view.ts';
import { IconMore, IconPin, IconSpark } from './Icon.tsx';
import { MemoMenu, type CopiedKind } from './MemoMenu.tsx';
import { AttachmentGrid } from './AttachmentGrid.tsx';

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

/** 渲染正文：URL 变安全链接（仅 http/https）；标签已剥离到卡片顶部胶囊行 */
function RichContent({ content }: { content: string }) {
  return <>{linkify(content, 'c')}</>;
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
  /** 只读查询视图（主题）：禁止双击编辑，不显示写操作菜单，仅保留标签跳转与展开 */
  readOnly?: boolean;
  /** 回顾/随机漫步等视图：提供跳回原时间线的入口 */
  onLocate?: (id: string) => void;
  /** 刚创建的卡片：短暂亮起暖金光环（墨迹未干） */
  fresh?: boolean;
}

export function MemoCard({ note, now, onPin, onEdit, onDelete, onTag, onRestore, onDeleteForever, trashMode, readOnly = false, onLocate, fresh = false }: MemoCardProps) {
  const [editing, setEditing] = useState(false);
  const [relatedOn, setRelatedOn] = useState(readRelatedEnabled);
  const [related, setRelated] = useState<Array<{ id: string; content: string; createdAt: number }> | null>(null);
  const [relatedOpen, setRelatedOpen] = useState(false);
  const [draft, setDraft] = useState(note.content);
  const [expanded, setExpanded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copied, setCopied] = useState<CopiedKind>(null);
  const editRef = useRef<HTMLTextAreaElement>(null);
  const composingRef = useRef(false);
  const moreRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const copyTimer = useRef<number | null>(null);

  useEffect(() => subscribeSmartPrefs(() => setRelatedOn(readRelatedEnabled())), []);

  // 正文变化后旧的联想结果作废
  useEffect(() => {
    setRelated(null);
    setRelatedOpen(false);
  }, [note.content]);

  useEffect(() => {
    if (confirmDelete) confirmRef.current?.focus();
  }, [confirmDelete]);

  useEffect(() => {
    if (editing) {
      const el = editRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    }
  }, [editing]);

  // 编辑区随正文自动增高（无内框），超过上限后内部滚动
  useEffect(() => {
    if (!editing) return;
    const el = editRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 520)}px`;
  }, [editing, draft]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [menuOpen]);

  useEffect(
    () => () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    },
    [],
  );

  const startEdit = () => {
    if (readOnly) return;
    setDraft(note.content);
    setMenuOpen(false);
    setCopied(null);
    setEditing(true);
  };
  const saveEdit = () => {
    const next = draft.trim();
    if (next.length > 0 && next !== note.content) onEdit(note.id, next);
    setEditing(false);
  };
  const cancelEdit = () => setEditing(false);

  const { body, tags } = useMemo(() => splitCardTags(note.content), [note.content]);

  // 「想起另一张」：点开时才在本机算一次相关卡片；再点收起
  const toggleRelated = () => {
    if (relatedOpen) {
      setRelatedOpen(false);
      return;
    }
    if (related === null) {
      const pool = getRelatedPool();
      const byId = new Map(pool.map((c) => [c.id, c]));
      const hits = findRelated({ id: note.id, content: note.content, createdAt: note.createdAt }, pool);
      setRelated(
        hits.flatMap((h) => {
          const c = byId.get(h.id);
          return c ? [{ id: c.id, content: c.content, createdAt: c.createdAt }] : [];
        }),
      );
    }
    setRelatedOpen(true);
  };

  const openRelated = (id: string) => {
    if (onLocate) onLocate(id);
    else window.location.hash = `#/note/${encodeURIComponent(id)}`;
  };
  const trash = trashMode ? trashStatus(note.deletedAt, now) : null;
  const tooLong = draft.length > 10000;
  const lineCount = body.split('\n').length + Math.floor(body.length / 42);
  const collapsible = !editing && lineCount > LONG_LINE_THRESHOLD;

  const copyText = async (text: string, kind: Exclude<CopiedKind, null>) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(null), 1400);
    } catch {
      setCopied(null);
    }
  };

  return (
    <li
      className={`memo-item group${note.pinned && !trashMode ? ' is-pinned' : ''}${menuOpen ? ' is-menu-open' : ''}${fresh ? ' is-fresh' : ''}${editing ? ' is-editing' : ''}`}
      data-note-id={note.id}
    >
      {editing ? (
        <>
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
                // 输入法组合期间的 Esc 只用于取消候选词，不能顺手把整段编辑草稿丢掉
                if (composingRef.current || e.nativeEvent.isComposing) return;
                e.preventDefault();
                cancelEdit();
              } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !composingRef.current && !e.nativeEvent.isComposing) {
                e.preventDefault();
                saveEdit();
              }
            }}
            rows={2}
            aria-label="编辑卡片"
            className="memo-content memo-edit w-full"
          />
          <div className="memo-edit-bar">
            {tooLong && (
              <span role="alert" className="text-[var(--danger)]">
                正文最多 10000 字
              </span>
            )}
            <div className="memo-edit-actions">
              <span className="memo-edit-count tabular">{draft.length}</span>
              <button type="button" className="btn btn-text btn-sm" onClick={cancelEdit}>
                {COPY.cancel}
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={saveEdit}
                disabled={tooLong || draft.trim().length === 0}
              >
                {COPY.save}
              </button>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <div className="memo-meta">
              <time className="tabular" dateTime={new Date(note.createdAt).toISOString()} title={formatFullDate(note.createdAt)}>
                {formatCardTime(note.createdAt)}
              </time>
              {note.pinned && !trashMode && (
                <span className="chip">
                  <IconPin size={11} />
                  置顶
                </span>
              )}
              {note.conflictOf && <span className="chip">冲突副本</span>}
              {note.deletedAt !== null && (
                <span>{trash ? (trash.expired ? COPY.trashExpired : trashDaysLeftText(trash.daysLeft)) : ''}</span>
              )}
            </div>
            <div ref={wrapRef} className="relative flex items-center gap-0.5">
              {trashMode ? (
                confirmDelete && onDeleteForever ? (
                  <>
                    <button
                      ref={confirmRef}
                      type="button"
                      className="memo-act is-danger"
                      title={COPY.confirmDeleteForever}
                      onClick={() => {
                        setConfirmDelete(false);
                        onDeleteForever(note.id);
                      }}
                    >
                      {COPY.confirmDeleteYes}
                    </button>
                    <button type="button" className="memo-act" onClick={() => setConfirmDelete(false)}>
                      {COPY.cancel}
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="memo-act is-accent"
                      onClick={() => {
                        setConfirmDelete(false);
                        onRestore?.(note.id);
                      }}
                    >
                      {COPY.restore}
                    </button>
                    {onDeleteForever && (
                      <button type="button" className="memo-act is-danger" onClick={() => setConfirmDelete(true)}>
                        {COPY.deleteForever}
                      </button>
                    )}
                  </>
                )
              ) : readOnly ? null : (
                <>
                  <button
                    ref={moreRef}
                    type="button"
                    className="memo-more"
                    aria-label={COPY.cardMenu}
                    aria-haspopup="menu"
                    aria-expanded={menuOpen}
                    onClick={() => {
                      setCopied(null);
                      setMenuOpen((v) => !v);
                    }}
                  >
                    <IconMore size={17} />
                  </button>
                  {menuOpen && (
                    <MemoMenu
                      note={note}
                      now={now}
                      copied={copied}
                      onPin={() => {
                        setMenuOpen(false);
                        setCopied(null);
                        onPin(note.id);
                      }}
                      onEdit={startEdit}
                      onCopyContent={() => void copyText(note.content, 'content')}
                      onCopyLink={() => void copyText(noteLink(note.id), 'link')}
                      onDelete={() => {
                        setMenuOpen(false);
                        setCopied(null);
                        onDelete(note.id);
                      }}
                      onClose={() => {
                        setMenuOpen(false);
                        setCopied(null);
                        window.requestAnimationFrame(() => moreRef.current?.focus());
                      }}
                    />
                  )}
                </>
              )}
            </div>
          </div>

          {trashMode && confirmDelete && (
            <p role="alert" className="mt-1.5 text-[11.5px] tracking-[0.02em] text-[var(--danger)]">
              {COPY.confirmDeleteForever}
            </p>
          )}

          {tags.length > 0 && (
            <div className="memo-tags">
              {tags.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => onTag(t.name)}
                  className="tag-inline"
                  title={`查看标签 #${t.name}`}
                >
                  {t.text}
                </button>
              ))}
            </div>
          )}
          {body.length > 0 && (
            <div className="memo-content memo-body" onDoubleClick={readOnly ? undefined : startEdit}>
              <div className={collapsible && !expanded ? 'clamp-12 memo-clamp' : undefined}>
                <RichContent content={body} />
              </div>
              {collapsible && (
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setExpanded((v) => !v)}
                  className="mt-2 inline-flex items-center text-[12.5px] text-[var(--accent)] transition-colors hover:text-[var(--accent-hover)]"
                >
                  {expanded ? COPY.collapse : COPY.tagExpand}
                </button>
              )}
            </div>
          )}
          {note.attachmentIds.length > 0 && <AttachmentGrid ids={note.attachmentIds} />}
          {onLocate && (
            <button
              type="button"
              onClick={() => onLocate(note.id)}
              className="mt-2 inline-flex items-center text-[12px] tracking-[0.02em] text-[var(--ink-muted)] transition-colors hover:text-[var(--accent)]"
            >
              {COPY.reviewLocate}
            </button>
          )}
          {relatedOn && !trashMode && !readOnly && body.trim().length > 0 && (
            <div className="memo-related">
              <button
                type="button"
                className="memo-related-toggle"
                aria-expanded={relatedOpen}
                title={COPY.relatedHint}
                onClick={toggleRelated}
              >
                <IconSpark size={12} className="shrink-0" />
                {relatedOpen ? COPY.relatedHide : COPY.relatedButton}
              </button>
              {relatedOpen && related !== null && (
                related.length === 0 ? (
                  <p className="memo-related-empty">{COPY.relatedEmpty}</p>
                ) : (
                  <ul className="memo-related-list" aria-label={COPY.relatedButton}>
                    {related.map((item) => {
                      const flat = splitCardTags(item.content).body.replace(/\s+/g, ' ').trim();
                      return (
                        <li key={item.id}>
                          <button type="button" className="memo-related-item" onClick={() => openRelated(item.id)}>
                            <span className="memo-related-snippet">{flat.length > 64 ? `${flat.slice(0, 64)}…` : flat}</span>
                            <span className="memo-related-date tabular">{formatCardTime(item.createdAt)}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )
              )}
            </div>
          )}
        </>
      )}
    </li>
  );
}
