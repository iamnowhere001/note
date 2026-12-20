import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { HARD_LENGTH_LIMIT } from '@note/core';
import { COPY, lengthLimitOver, tagLinkTitle, trashDaysLeftText } from '../design/copy.ts';
import { trashStatus } from '../domain/notes/trash.ts';
import { noteLink } from '../app/tauri.ts';
import { findRelated, getRelatedPool } from '../domain/notes/related.ts';
import { formatCardTime, formatFullDate, splitCardTags, type NoteView } from '../domain/notes/view.ts';
import { IconMore, IconPin, IconSend, IconSpark } from './Icon.tsx';
import { MemoMenu, type CopiedKind } from './MemoMenu.tsx';
import { AttachmentGrid } from './AttachmentGrid.tsx';
import { RichContent } from './rich/RichContent.tsx';
import { RichEditor, type RichEditorHandle } from './rich/RichEditor.tsx';
import { RichFormatBar } from './rich/RichFormatBar.tsx';
import { INITIAL_FORMAT_STATE, type FormatState } from './rich/richSelection.ts';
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
  /** 已配置云端账号时才提供「复制链接」；仅本机时只复制可离线带走的纯文本 */
  canCopyLink?: boolean;
}

function MemoCardInner({
  note,
  now,
  onPin,
  onEdit,
  onDelete,
  onTag,
  onRestore,
  onDeleteForever,
  trashMode,
  readOnly = false,
  onLocate,
  fresh = false,
  canCopyLink = false,
}: MemoCardProps) {
  const [editing, setEditing] = useState(false);
  const relatedOn = useRelatedEnabled();
  const [relatedState, setRelatedState] = useState<{ content: string; open: boolean; items: RelatedItem[] | null } | null>(null);
  const [draft, setDraft] = useState(note.content);
  const [editKey, setEditKey] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copied, setCopied] = useState<CopiedKind>(null);
  const [formatState, setFormatState] = useState<FormatState>(INITIAL_FORMAT_STATE);
  const editorRef = useRef<RichEditorHandle>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const itemRef = useRef<HTMLLIElement>(null);
  const copyTimer = useRef<number | null>(null);
  // 进入/退出编辑时记录卡片在视口里的位置，避免聚焦或高度变化把卡片滚出原来的位置
  const enterAnchor = useRef<number | null>(null);
  const exitAnchor = useRef<number | null>(null);
  const restoreFocusOnExit = useRef(false);

  const keepPosition = useCallback((top: number | null) => {
    const li = itemRef.current;
    if (top === null || !li) return;
    const delta = li.getBoundingClientRect().top - top;
    if (Math.abs(delta) > 1) window.scrollBy(0, delta);
  }, []);

  useLayoutEffect(() => {
    if (editing) {
      const anchor = enterAnchor.current;
      enterAnchor.current = null;
      keepPosition(anchor);
      // 编辑器自动增高/浏览器滚动锚定可能带来二次位移，下一帧再校准一次
      if (anchor !== null) window.requestAnimationFrame(() => keepPosition(anchor));
    } else if (restoreFocusOnExit.current) {
      restoreFocusOnExit.current = false;
      const anchor = exitAnchor.current;
      exitAnchor.current = null;
      keepPosition(anchor);
      const focusBack = () => moreRef.current?.focus({ preventScroll: true });
      if (anchor !== null) {
        window.requestAnimationFrame(() => {
          keepPosition(anchor);
          focusBack();
        });
      } else {
        focusBack();
      }
    }
  }, [editing, keepPosition]);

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

  const focusMenuButton = useCallback(() => {
    window.requestAnimationFrame(() => moreRef.current?.focus({ preventScroll: true }));
  }, []);

  const startEdit = () => {
    if (readOnly) return;
    enterAnchor.current = itemRef.current?.getBoundingClientRect().top ?? null;
    setDraft(note.content);
    setFormatState(INITIAL_FORMAT_STATE);
    setMenuOpen(false);
    setCopied(null);
    setEditKey((k) => k + 1);
    setEditing(true);
  };
  const leaveEdit = () => {
    exitAnchor.current = itemRef.current?.getBoundingClientRect().top ?? null;
    restoreFocusOnExit.current = true;
    setEditing(false);
  };
  const saveEdit = () => {
    const next = draft.trim();
    if (next.length > 0 && next !== note.content) onEdit(note.id, next);
    leaveEdit();
  };
  const cancelEdit = () => leaveEdit();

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
  const draftLength = editing ? richVisibleLength(draft) : 0;
  const editingTooLong = editing && draftLength > HARD_LENGTH_LIMIT;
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
      ref={itemRef}
      className={`memo-item group${note.pinned && !trashMode ? ' is-pinned' : ''}${menuOpen ? ' is-menu-open' : ''}${fresh ? ' is-fresh' : ''}${editing ? ' is-editing' : ''}`}
      data-note-id={note.id}
      data-note-state={editing ? 'editing' : menuOpen ? 'menu' : 'idle'}
    >
      {editing ? (
        <>
          <RichEditor
            key={editKey}
            ref={editorRef}
            value={draft}
            onChange={setDraft}
            ariaLabel={COPY.editCardInput}
            autoFocus
            maxHeight={520}
            onSubmit={saveEdit}
            onEscape={cancelEdit}
            onFormatStateChange={setFormatState}
            className="memo-content memo-edit w-full"
          />
          <div className="memo-edit-bar">
            {editingTooLong && (
              <span role="alert" className="text-[var(--danger)]">
                {lengthLimitOver(draftLength)}
              </span>
            )}
            <RichFormatBar
              className="rich-inline-format-bar memo-edit-tools"
              state={formatState}
              onExec={(cmd) => editorRef.current?.exec(cmd)}
            />
            <div className="memo-edit-actions">
              <span className="memo-edit-count tabular">{draftLength}</span>
              <button type="button" className="btn btn-text btn-sm" onClick={cancelEdit}>
                {COPY.cancel}
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm composer-send memo-edit-send"
                onClick={saveEdit}
                disabled={editingTooLong || draft.trim().length === 0}
                aria-label={COPY.save}
                title={COPY.save}
              >
                <IconSend size={16} />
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
                  {COPY.pinnedBadge}
                </span>
              )}
              {note.conflictOf && <span className="chip">{COPY.conflictBadge}</span>}
              {note.deletedAt !== null && (
                <span>{trash ? (trash.expired ? COPY.trashExpired : trashDaysLeftText(trash.daysLeft)) : ''}</span>
              )}
            </div>
            <div ref={wrapRef} className="relative flex items-center gap-0.5">
              {relatedOn && !trashMode && !readOnly && body.trim().length > 0 && (
                <button
                  type="button"
                  className="memo-spark"
                  aria-label={COPY.relatedButton}
                  title={COPY.relatedHint}
                  aria-expanded={related?.open ?? false}
                  onClick={toggleRelated}
                >
                  <IconSpark size={15} />
                </button>
              )}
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
                      canCopyLink={canCopyLink}
                      onPin={() => {
                        setMenuOpen(false);
                        setCopied(null);
                        onPin(note.id);
                        focusMenuButton();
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
                        focusMenuButton();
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
                  title={tagLinkTitle(t.name)}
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
          {relatedOn && !trashMode && !readOnly && related?.open && related.items !== null && (
            <div className="memo-related">
              {related.items.length === 0 ? (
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
              )}
            </div>
          )}
        </>
      )}
    </li>
  );
}

export const MemoCard = memo(MemoCardInner);
