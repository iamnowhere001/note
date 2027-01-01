import { memo, type ReactNode } from 'react';
import { COPY, relatedPercentLabel, trashDaysLeftText } from '../../design/copy.ts';
import { formatDateTimeSec, formatFullDate, type NoteView } from '../../domain/notes/view.ts';
import { cardTimeText } from './cardTime.ts';
import { noteLink } from '../../app/tauri.ts';
import { richToPlain } from '../../domain/rich/richText.ts';
import { IconCheck, IconMore, IconPin, IconRestore, IconSpark } from '../icons/Icon.tsx';
import { MemoMenu } from './MemoMenu.tsx';
import { TrashMenu } from './TrashMenu.tsx';
import { MemoEditFields } from './MemoEditFields.tsx';
import { useRelatedEnabled } from './SmartPrefs.tsx';
import { MemoCardBody, type MemoRelation } from './MemoCardBody.tsx';
import { useMemoCardController } from './useMemoCardController.ts';
import { useCardLongPress } from '../../hooks/useCardLongPress.ts';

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
  /** Android 触屏长按卡片：进入多选并勾中该条（M185-04） */
  onLongPress?: (id: string) => void;
  /** 相关笔记弹窗 · 本笔记栏：不再显示联想入口 */
  hideRelated?: boolean;
  /** 覆盖联想入口行为（相关笔记弹窗右栏：切换为当前笔记） */
  onOpenRelated?: () => void;
  relatedLabel?: string;
  relatedTitle?: string;
  /** 相关笔记弹窗右栏：相关度百分比与共同标签 key */
  relation?: MemoRelation;
  /** 默认展开长正文（弹窗里的本笔记直接完整可读） */
  defaultExpanded?: boolean;
  /** 大模型批注入口：'menu' 只进「…」菜单（时间线默认）；'inline' 笔记底部小字按钮（周回顾重读三张）；'none' 不提供 */
  annotationEntry?: 'menu' | 'inline' | 'none';
  /** 相关笔记弹窗右栏：大模型挑选理由（只在该右栏的 AI 排序下显示） */
  aiReason?: string;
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
  onLongPress,
  hideRelated = false,
  onOpenRelated,
  relatedLabel,
  relatedTitle,
  relation,
  defaultExpanded = false,
  annotationEntry = 'menu',
  aiReason,
  toolbarExtra,
}: MemoCardProps) {
  const relatedOn = useRelatedEnabled();
  const {
    editing,
    expanded,
    setExpanded,
    menuOpen,
    setMenuOpen,
    annotOpen,
    setAnnotOpen,
    confirmDelete,
    setConfirmDelete,
    copied,
    setCopied,
    overflows,
    body,
    tags,
    annotInput,
    trash,
    collapsed,
    bodyClampRef,
    moreRef,
    confirmCancelRef,
    wrapRef,
    itemRef,
    startEdit,
    saveEdit,
    cancelEdit,
    handleDoubleClick,
    handleRelated,
    openAnnot,
    openSuggestTags,
    copyText,
    focusMenuButton,
  } = useMemoCardController({
    note,
    now,
    readOnly,
    selecting,
    defaultExpanded,
    onEdit,
    onOpenRelated,
    trashMode: Boolean(trashMode),
  });
  const longPress = useCardLongPress(
    Boolean(onLongPress) && !editing && !readOnly && !selecting && !trashMode,
    onLongPress ? () => onLongPress(note.id) : undefined,
  );

  return (
    <li
      ref={itemRef}
      className={`memo-item group${note.pinned && !trashMode ? ' is-pinned' : ''}${menuOpen ? ' is-menu-open' : ''}${fresh ? ' is-fresh' : ''}${editing ? ' is-editing' : ''}${selecting ? ' is-selecting' : ''}${selected ? ' is-selected' : ''}`}
      data-note-id={note.id}
      data-note-state={editing ? 'editing' : menuOpen ? 'menu' : 'idle'}
      onClick={selecting ? () => onToggleSelect?.(note.id) : undefined}
      onDoubleClick={handleDoubleClick}
      {...longPress}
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
                <time
                  className="tabular"
                  dateTime={new Date(note.createdAt).toISOString()}
                  title={formatFullDate(note.createdAt)}
                >
                  {cardTimeText(note.createdAt, now)}
                </time>
              )}
              {note.pinned && !trashMode && (
                <span className="chip">
                  <IconPin size={12} />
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
                      <IconSpark size={16} />
                    </button>
                  )}
                  {trashMode ? (
                    !confirmDelete && (
                      <>
                        {onRestore && (
                          <button
                            type="button"
                            className="memo-restore"
                            onClick={() => {
                              setMenuOpen(false);
                              setConfirmDelete(false);
                              onRestore(note.id);
                            }}
                          >
                            <IconRestore size={14} />
                            {COPY.restore}
                          </button>
                        )}
                        <button
                          ref={moreRef}
                          type="button"
                          className="memo-more"
                          aria-label={COPY.trashMenuLabel}
                          aria-haspopup="menu"
                          aria-expanded={menuOpen}
                          onClick={() => setMenuOpen((v) => !v)}
                        >
                          <IconMore size={16} />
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
                        <IconMore size={16} />
                      </button>
                      {menuOpen && (
                        <MemoMenu
                          note={note}
                          now={now}
                          copied={copied}
                          canCopyLink={canCopyLink}
                          onAnnotate={annotationEntry === 'menu' ? openAnnot : undefined}
                          onSuggestTags={openSuggestTags}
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
              <span role="alert" className="trash-confirm-text">
                {COPY.confirmDeleteForever}
              </span>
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

          <MemoCardBody
            note={note}
            now={now}
            body={body}
            tags={tags}
            bodyClampRef={bodyClampRef}
            collapsed={collapsed}
            overflows={overflows}
            expanded={expanded}
            onToggleExpand={() => setExpanded((v) => !v)}
            selecting={selecting}
            relation={relation}
            aiReason={aiReason}
            onTag={onTag}
            onLocate={onLocate}
            annotationEntry={annotationEntry}
            annotOpen={annotOpen}
            annotInput={annotInput}
            onCloseAnnot={() => setAnnotOpen(false)}
          />
        </>
      )}
    </li>
  );
}

export const MemoCard = memo(MemoCardInner);
