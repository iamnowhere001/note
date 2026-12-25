import { lazy, memo, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { COPY, relatedPercentLabel, relatedSharedTagTitle, tagLinkTitle, trashDaysLeftText } from '../../design/copy.ts';
import type { AnnotationInput } from '../../domain/ai/annotation.ts'; import { trashStatus } from '../../domain/notes/trash.ts';
import { noteLink } from '../../app/tauri.ts'; import { openRelatedDialog } from '../../domain/notes/relatedOpen.ts';
import { formatCardTime, formatDateTimeSec, formatFullDate, splitCardTags, type NoteView } from '../../domain/notes/view.ts';
import { IconCheck, IconMore, IconPin, IconSpark } from '../icons/Icon.tsx'; import { MemoMenu, type CopiedKind } from './MemoMenu.tsx';
import { TrashMenu } from './TrashMenu.tsx'; import { AttachmentGrid } from './AttachmentGrid.tsx';
import { RichContent } from '../rich/RichContent.tsx';
import { MemoEditFields } from './MemoEditFields.tsx';
import { richToPlain } from '../../domain/rich/richText.ts';
import { useRelatedEnabled } from './SmartPrefs.tsx';

// 批注按需加载：时间线在首屏，AnnotationNote / 入口模块都不进入口静态闭包（ADR-0033 §5.2）
const AnnotationNoteLazy = lazy(() => import('../review/AnnotationNote.tsx').then((m) => ({ default: m.AnnotationNote })));
const AnnotationEntryLazy = lazy(() => import('../review/AnnotationEntry.tsx').then((m) => ({ default: m.AnnotationEntry })));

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
  /** 刚创建的笔记：短暂亮起暖金光环（墨迹未干） */
  fresh?: boolean;
  /** 已配置云端账号时才提供「复制链接」；仅本机时只复制可离线带走的纯文本 */
  canCopyLink?: boolean;
  /** 多选笔记模式 */
  selecting?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
  /** 相关笔记弹窗 · 本笔记栏：不再显示联想入口 */
  hideRelated?: boolean;
  /** 覆盖联想入口行为（相关笔记弹窗右栏：切换为当前笔记） */
  onOpenRelated?: () => void;
  relatedLabel?: string;
  relatedTitle?: string;
  /** 相关笔记弹窗右栏：相关度百分比与共同标签 key */
  relation?: { percent: number; sharedTags: readonly string[]; clues?: readonly string[] };
  /** 默认展开长正文（弹窗里的本笔记直接完整可读） */
  defaultExpanded?: boolean;
  /** 大模型批注入口：'menu' 只进「…」菜单（时间线默认）；'inline' 笔记底部小字按钮（周回顾重读三张）；'none' 不提供 */
  annotationEntry?: 'menu' | 'inline' | 'none';
  /** 相关笔记弹窗右栏：笔记工具栏追加的按需操作（由弹窗传入，保持笔记入口轻量） */
  toolbarExtra?: ReactNode;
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
  hideRelated = false,
  onOpenRelated,
  relatedLabel,
  relatedTitle,
  relation,
  defaultExpanded = false,
  annotationEntry = 'menu',
  toolbarExtra,
}: MemoCardProps) {
  const [editing, setEditing] = useState(false);
  const relatedOn = useRelatedEnabled();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [menuOpen, setMenuOpen] = useState(false);
  const [annotOpen, setAnnotOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copied, setCopied] = useState<CopiedKind>(null);
  // 正文超过 5 行才显示「展开」：折叠态按实际渲染测量是否溢出（不靠字数估算，换行/窄屏/字号都准）
  const [overflows, setOverflows] = useState(false);
  const bodyClampRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  const confirmCancelRef = useRef<HTMLButtonElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const itemRef = useRef<HTMLLIElement>(null);
  const copyTimer = useRef<number | null>(null);
  // 进入/退出编辑时记录笔记在视口里的位置，避免聚焦或高度变化把笔记滚出原来的位置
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

  // 正文改了（保存编辑/同步更新）：批注按正文哈希失效，收起旧的展开态
  useEffect(() => {
    setAnnotOpen(false);
  }, [note.content]);

  // 弹窗滚动容器里笔记菜单可能被裁切：打开后立刻把菜单滚进可视区（配合 related.css 的展开留白）
  useLayoutEffect(() => {
    if (!menuOpen) return;
    const wrap = wrapRef.current;
    const host = wrap?.closest<HTMLElement>('.related-pane-scroll');
    if (!wrap || !host) return;
    const menu = wrap.querySelector<HTMLElement>('[role="menu"]');
    if (!menu) return;
    const hostRect = host.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    if (menuRect.bottom > hostRect.bottom - 8) host.scrollTop += menuRect.bottom - (hostRect.bottom - 8);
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
    setAnnotOpen(false);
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

  // 双击整张笔记任意非交互区域进入编辑（按钮/标签/菜单/输入控件除外）
  const handleDoubleClick = (e: ReactMouseEvent<HTMLLIElement>) => {
    if (editing || readOnly || selecting) return;
    const target = e.target instanceof Element ? e.target : null;
    if (target?.closest('button, a, input, textarea, select, [contenteditable="true"], [role="menu"], [role="option"], .annot')) return;
    startEdit();
  };

  const { body, tags } = useMemo(() => {
    const split = splitCardTags(note.content);
    return { body: split.body, tags: split.tags };
  }, [note.content]);

  // 联想入口：默认打开全局「相关笔记」弹窗；弹窗右栏传入 onOpenRelated 时改为切换当前笔记
  const handleRelated = () => {
    setMenuOpen(false);
    setCopied(null);
    if (onOpenRelated) onOpenRelated();
    else openRelatedDialog(note.id);
  };

  // 从「…」菜单打开笔记批注：关闭菜单、在笔记底部展开（同一缓存跨入口共享）
  const openAnnot = () => {
    setMenuOpen(false);
    setCopied(null);
    setAnnotOpen(true);
  };

  const annotInput = useMemo<AnnotationInput>(
    () => ({
      noteId: note.id,
      content: note.content,
      ageDays: Math.max(0, Math.floor((now - note.createdAt) / 86_400_000)),
    }),
    [note.id, note.content, note.createdAt, now],
  );

  const trash = trashMode ? trashStatus(note.deletedAt, now) : null;
  const collapsed = !editing && !expanded;

  // 折叠态正文实测是否超过 5 行：宽度/字号变化后重新判断；展开后保留 overflows 以便显示「收起」
  useLayoutEffect(() => {
    const el = bodyClampRef.current;
    if (!el || !collapsed) return;
    const measure = () => setOverflows(el.scrollHeight > el.clientHeight + 1);
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [collapsed, body]);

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
              {relation && (
                <span className="memo-match" title={COPY.relatedMatchHint}>
                  <span className="memo-match-meter" aria-hidden="true">
                    <span className="memo-match-fill" style={{ width: `${relation.percent}%` }} />
                  </span>
                  <span className="tabular">{relatedPercentLabel(relation.percent)}</span>
                </span>
              )}
            </div>
            <div ref={wrapRef} className="relative flex items-center gap-0.5">
              {!selecting && (
                <>
              {toolbarExtra}
              {relatedOn && !hideRelated && !trashMode && !readOnly && body.trim().length > 0 && (
                <button
                  type="button"
                  className="memo-spark"
                  aria-label={relatedLabel ?? COPY.relatedButton}
                  title={relatedTitle ?? COPY.relatedSparkHint}
                  aria-haspopup={onOpenRelated ? undefined : 'dialog'}
                  onClick={handleRelated}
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
                      onAnnotate={annotationEntry === 'menu' ? openAnnot : undefined}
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
                  className={`tag-inline${relation?.sharedTags.includes(t.key) ? ' is-shared' : ''}`}
                  title={relation?.sharedTags.includes(t.key) ? relatedSharedTagTitle(t.name) : tagLinkTitle(t.name)}
                >
                  {t.text}
                </button>
              ))}
            </div>
          )}
          {body.length > 0 && (
            <div className={`memo-content memo-body${selecting ? ' is-selectable' : ''}`}>
              <div ref={bodyClampRef} className={collapsed ? `clamp-5${overflows ? ' memo-clamp' : ''}` : undefined}>
                <RichContent className="memo-rich-body" content={body} />
              </div>
              {overflows && (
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
          {relation && (relation.clues?.length ?? 0) > 0 && (
            <div className="memo-clues"><span className="memo-clues-label">{COPY.relatedCluesLabel}</span>
              {(relation.clues ?? []).slice(0, 2).map((clue) => <span key={clue} className="memo-clue-chip" title={COPY.relatedClueChipHint}>{clue}</span>)}</div>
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
          {annotationEntry === 'menu' && annotOpen ? (
            <Suspense fallback={null}>
              <AnnotationNoteLazy
                input={annotInput}
                label={COPY.annotLabel}
                now={now}
                className="annot-embedded"
                autoAsk
                onCollapse={() => setAnnotOpen(false)}
              />
            </Suspense>
          ) : null}
          {annotationEntry === 'inline' ? (
            <Suspense fallback={null}>
              <AnnotationEntryLazy input={annotInput} now={now} className="mt-2" />
            </Suspense>
          ) : null}
        </>
      )}
    </li>
  );
}

export const MemoCard = memo(MemoCardInner);
