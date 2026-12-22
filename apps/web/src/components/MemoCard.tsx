import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { COPY, tagLinkTitle, trashDaysLeftText } from '../design/copy.ts';
import { trashStatus } from '../domain/notes/trash.ts';
import { noteLink } from '../app/tauri.ts';
import { findRelated, getRelatedPool } from '../domain/notes/related.ts';
import { formatCardTime, formatDateTimeSec, formatFullDate, splitCardTags, type NoteView } from '../domain/notes/view.ts';
import { IconCheck, IconMore, IconPin, IconSpark } from './Icon.tsx';
import { MemoMenu, type CopiedKind } from './MemoMenu.tsx';
import { TrashMenu } from './TrashMenu.tsx';
import { AttachmentGrid } from './AttachmentGrid.tsx';
import { RichContent } from './rich/RichContent.tsx';
import { MemoEditFields } from './MemoEditFields.tsx';
import { richToPlain } from '../domain/rich/richText.ts';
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
  onEdit: (id: string, content: string, attachmentIds?: string[]) => void;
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
  /** 多选笔记模式 */
  selecting?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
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
  selecting = false,
  selected = false,
  onToggleSelect,
}: MemoCardProps) {
  const [editing, setEditing] = useState(false);
  const relatedOn = useRelatedEnabled();
  const [relatedState, setRelatedState] = useState<{ content: string; open: boolean; items: RelatedItem[] | null } | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copied, setCopied] = useState<CopiedKind>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  const confirmCancelRef = useRef<HTMLButtonElement>(null);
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
    // 破坏性确认默认把焦点放在「取消」，避免连按回车误删
    if (confirmDelete) confirmCancelRef.current?.focus({ preventScroll: true });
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
    setMenuOpen(false);
    setCopied(null);
    setEditing(true);
  };
  const leaveEdit = () => {
    exitAnchor.current = itemRef.current?.getBoundingClientRect().top ?? null;
    restoreFocusOnExit.current = true;
    setEditing(false);
  };
  const saveEdit = (content: string, attachmentIds: string[]) => {
    const idsChanged =
      attachmentIds.length !== note.attachmentIds.length || attachmentIds.some((id, i) => id !== note.attachmentIds[i]);
    if (content.length > 0 && (content !== note.content || idsChanged)) onEdit(note.id, content, attachmentIds);
    leaveEdit();
  };
  const cancelEdit = () => leaveEdit();

  // 双击整张卡片任意非交互区域进入编辑（按钮/标签/菜单/输入控件除外）
  const handleDoubleClick = (e: ReactMouseEvent<HTMLLIElement>) => {
    if (editing || readOnly || selecting) return;
    const target = e.target instanceof Element ? e.target : null;
    if (target?.closest('button, a, input, textarea, select, [contenteditable="true"], [role="menu"], [role="option"]')) return;
    startEdit();
  };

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
      className={`memo-item group${note.pinned && !trashMode ? ' is-pinned' : ''}${menuOpen ? ' is-menu-open' : ''}${fresh ? ' is-fresh' : ''}${editing ? ' is-editing' : ''}${selecting ? ' is-selecting' : ''}${selected ? ' is-selected' : ''}`}
      data-note-id={note.id}
      data-note-state={editing ? 'editing' : menuOpen ? 'menu' : 'idle'}
      onClick={selecting ? () => onToggleSelect?.(note.id) : undefined}
      onDoubleClick={handleDoubleClick}
    >
      {editing ? (
        <MemoEditFields
          noteId={note.id}
          initialContent={note.content}
          initialAttachmentIds={note.attachmentIds}
          onSave={saveEdit}
          onCancel={cancelEdit}
        />
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <div className="memo-meta">
              {selecting && (
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={selected}
                  aria-label={COPY.tagSelectItem}
                  className={`memo-check${selected ? ' is-checked' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleSelect?.(note.id);
                  }}
                >
                  {selected && <IconCheck size={12} />}
                </button>
              )}
              {trashMode && note.deletedAt !== null ? (
                <time
                  className="tabular trash-deleted-at"
                  dateTime={new Date(note.deletedAt).toISOString()}
                  title={formatFullDate(note.deletedAt)}
                >
                  {COPY.trashDeletedPrefix} {formatDateTimeSec(note.deletedAt)}
                </time>
              ) : (
                <time className="tabular" dateTime={new Date(note.createdAt).toISOString()} title={formatFullDate(note.createdAt)}>
                  {formatCardTime(note.createdAt)}
                </time>
              )}
              {note.pinned && !trashMode && (
                <span className="chip">
                  <IconPin size={11} />
                  {COPY.pinnedBadge}
                </span>
              )}
              {note.conflictOf && <span className="chip">{COPY.conflictBadge}</span>}
              {trash && (
                <span className={`trash-expiry${!trash.expired && trash.daysLeft <= 1 ? ' is-soon' : ''}`}>
                  {trash.expired ? COPY.trashExpired : trashDaysLeftText(trash.daysLeft)}
                </span>
              )}
            </div>
            <div ref={wrapRef} className="relative flex items-center gap-0.5">
              {!selecting && (
                <>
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
                !confirmDelete && (
                  <>
                    <button
                      ref={moreRef}
                      type="button"
                      className="memo-more"
                      aria-label={COPY.trashMenuLabel}
                      aria-haspopup="menu"
                      aria-expanded={menuOpen}
                      onClick={() => setMenuOpen((v) => !v)}
                    >
                      <IconMore size={17} />
                    </button>
                    {menuOpen && (
                      <TrashMenu
                        onRestore={() => {
                          setMenuOpen(false);
                          setConfirmDelete(false);
                          onRestore?.(note.id);
                        }}
                        onDeleteForever={
                          onDeleteForever
                            ? () => {
                                setMenuOpen(false);
                                setConfirmDelete(true);
                              }
                            : undefined
                        }
                        onClose={() => {
                          setMenuOpen(false);
                          focusMenuButton();
                        }}
                      />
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
                </>
              )}
            </div>
          </div>

          {trashMode && confirmDelete && onDeleteForever && (
            <div
              className="trash-confirm"
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  setConfirmDelete(false);
                  focusMenuButton();
                }
              }}
            >
              <span role="alert" className="trash-confirm-text">{COPY.confirmDeleteForever}</span>
              <span className="trash-confirm-actions">
                <button
                  ref={confirmCancelRef}
                  type="button"
                  className="memo-act"
                  onClick={() => {
                    setConfirmDelete(false);
                    focusMenuButton();
                  }}
                >
                  {COPY.cancel}
                </button>
                <button
                  type="button"
                  className="memo-act is-danger trash-confirm-danger"
                  onClick={() => {
                    setConfirmDelete(false);
                    onDeleteForever(note.id);
                  }}
                >
                  {COPY.confirmDeleteYes}
                </button>
              </span>
            </div>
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
            <div className={`memo-content memo-body${selecting ? ' is-selectable' : ''}`}>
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
          {note.attachmentIds.length > 0 && <AttachmentGrid ids={note.attachmentIds} selectable={selecting} />}
          {onLocate && (
            <button
              type="button"
              onClick={() => onLocate(note.id)}
              className="mt-2 inline-flex items-center text-[12px] tracking-[0.02em] text-[var(--ink-muted)] transition-colors hover:text-[var(--accent)]"
            >
              {COPY.reviewLocate}
            </button>
          )}
          {relatedOn && !selecting && !trashMode && !readOnly && related?.open && related.items !== null && (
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
