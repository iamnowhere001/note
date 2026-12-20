import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { COPY, trashDaysLeftText } from '../design/copy.ts';
import { trashStatus } from '../domain/notes/trash.ts';
import { noteLink } from '../app/tauri.ts';
import { findRelated, getRelatedPool } from '../domain/notes/related.ts';
import { formatCardTime, formatFullDate, splitCardTags, type NoteView } from '../domain/notes/view.ts';
import { IconMore, IconPin, IconSpark } from './Icon.tsx';
import { MemoMenu, type CopiedKind } from './MemoMenu.tsx';
import { AttachmentGrid } from './AttachmentGrid.tsx';
import { RichContent } from './rich/RichContent.tsx';
import { RichEditor } from './rich/RichEditor.tsx';
import { richToPlain, richVisibleLength } from '../domain/rich/richText.ts';
import { useRelatedEnabled } from './SmartPrefs.tsx';

const LONG_LINE_THRESHOLD = 12;

interface RelatedItem {
  id: string;
  content: string;
  createdAt: number;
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

function MemoCardInner({ note, now, onPin, onEdit, onDelete, onTag, onRestore, onDeleteForever, trashMode, readOnly = false, onLocate, fresh = false }: MemoCardProps) {
  const [editing, setEditing] = useState(false);
  const relatedOn = useRelatedEnabled();
  const [relatedState, setRelatedState] = useState<{ content: string; open: boolean; items: RelatedItem[] | null } | null>(null);
  const [draft, setDraft] = useState(note.content);
  const [editKey, setEditKey] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copied, setCopied] = useState<CopiedKind>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const copyTimer = useRef<number | null>(null);

  useEffect(() => {
    if (confirmDelete) confirmRef.current?.focus();
  }, [confirmDelete]);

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
    setEditKey((k) => k + 1);
    setEditing(true);
  };
  const saveEdit = () => {
    const next = draft.trim();
    if (next.length > 0 && next !== note.content) onEdit(note.id, next);
    setEditing(false);
  };
  const cancelEdit = () => setEditing(false);

  const { body, tags, lineCount } = useMemo(() => {
    const split = splitCardTags(note.content);
    return {
      body: split.body,
      tags: split.tags,
      lineCount: split.body.split('\n').length + Math.floor(split.body.length / 42),
    };
  }, [note.content]);
  const related = relatedState && relatedState.content === note.content ? relatedState : null;

  // 「想起另一张」：点开时才在本机算一次相关卡片；再点收起
  const toggleRelated = () => {
    if (related?.open) {
      setRelatedState({ ...related, open: false });
      return;
    }
    let items = related?.items ?? null;
    if (items === null) {
      const pool = getRelatedPool();
      const byId = new Map(pool.map((c) => [c.id, c]));
      const hits = findRelated({ id: note.id, content: note.content, createdAt: note.createdAt }, pool);
      items = hits.flatMap((h) => {
        const c = byId.get(h.id);
        return c ? [{ id: c.id, content: c.content, createdAt: c.createdAt }] : [];
      });
    }
    setRelatedState({ content: note.content, open: true, items });
  };

  const openRelated = (id: string) => {
    if (onLocate) onLocate(id);
    else window.location.hash = `#/note/${encodeURIComponent(id)}`;
  };
  const trash = trashMode ? trashStatus(note.deletedAt, now) : null;
  const editingTooLong = editing && richVisibleLength(draft) > 10000;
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
          <RichEditor
            key={editKey}
            value={draft}
            onChange={setDraft}
            ariaLabel="编辑卡片"
            autoFocus
            maxHeight={520}
            onSubmit={saveEdit}
            onEscape={cancelEdit}
            showFormatBar
            className="memo-content memo-edit w-full"
          />
          <div className="memo-edit-bar">
            <span className="memo-edit-hint">{COPY.composerHint}</span>
            {editingTooLong && (
              <span role="alert" className="text-[var(--danger)]">
                正文最多 10000 字
              </span>
            )}
            <div className="memo-edit-actions">
              <span className="memo-edit-count tabular">{richVisibleLength(draft)}</span>
              <button type="button" className="btn btn-text btn-sm" onClick={cancelEdit}>
                {COPY.cancel}
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={saveEdit}
                disabled={editingTooLong || draft.trim().length === 0}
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
                      onCopyContent={() => void copyText(richToPlain(note.content), 'content')}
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
                <RichContent className="memo-rich-body" content={body} />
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
                aria-expanded={related?.open ?? false}
                title={COPY.relatedHint}
                onClick={toggleRelated}
              >
                <IconSpark size={12} className="shrink-0" />
                {related?.open ? COPY.relatedHide : COPY.relatedButton}
              </button>
              {related?.open && related.items !== null && (
                related.items.length === 0 ? (
                  <p className="memo-related-empty">{COPY.relatedEmpty}</p>
                ) : (
                  <ul className="memo-related-list" aria-label={COPY.relatedButton}>
                    {related.items.map((item) => {
                      const flat = richToPlain(splitCardTags(item.content).body).replace(/\s+/g, ' ').trim();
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

export const MemoCard = memo(MemoCardInner);
