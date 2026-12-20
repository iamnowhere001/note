import { useEffect, useRef } from 'react';
import { COPY, wordCountLabel } from '../design/copy.ts';
import { formatMonthDayTime, noteCharCount, type NoteView } from '../domain/notes/view.ts';
import { openHistoryDialog } from '../domain/notes/historyOpen.ts';
import { IconCopy, IconEdit, IconHistory, IconLink, IconPin, IconTrash } from './Icon.tsx';

export type CopiedKind = 'content' | 'link' | null;

interface Props {
  note: NoteView;
  now: number;
  copied: CopiedKind;
  /** 未配置云端账号时不提供「复制链接」，避免复制出打不开的本机地址 */
  canCopyLink?: boolean;
  onPin: () => void;
  onEdit: () => void;
  onCopyContent: () => void;
  onCopyLink: () => void;
  onDelete: () => void;
  onClose: () => void;
}

/** 卡片右上角「…」菜单：收拢卡片操作，底部展示字数与写于/编辑于时间（参考 flomo） */
export function MemoMenu({ note, now, copied, canCopyLink = false, onPin, onEdit, onCopyContent, onCopyLink, onDelete, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
  }, []);

  const move = (delta: number) => {
    const items = [...(ref.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
    if (items.length === 0) return;
    const idx = items.indexOf(document.activeElement as HTMLButtonElement);
    items[(idx + delta + items.length) % items.length]?.focus();
  };

  const edited = (note.updatedAt ?? 0) - note.createdAt > 60_000;
  const ts = edited ? (note.updatedAt ?? note.createdAt) : note.createdAt;

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={COPY.cardMenu}
      className="memo-menu pop-in"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          move(1);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          move(-1);
        }
      }}
    >
      <button type="button" role="menuitem" className="memo-menu-item" onClick={onPin}>
        <IconPin size={15} />
        {note.pinned ? COPY.unpin : COPY.pin}
      </button>
      <button type="button" role="menuitem" className="memo-menu-item" onClick={onEdit}>
        <IconEdit size={15} />
        {COPY.edit}
      </button>
      <button
        type="button"
        role="menuitem"
        className="memo-menu-item"
        onClick={() => {
          onClose();
          openHistoryDialog(note.id);
        }}
      >
        <IconHistory size={15} />
        {COPY.historyTitle}
      </button>
      <button type="button" role="menuitem" className="memo-menu-item" onClick={onCopyContent}>
        <IconCopy size={15} />
        {copied === 'content' ? COPY.copied : COPY.copyContent}
      </button>
      {canCopyLink && (
        <button type="button" role="menuitem" className="memo-menu-item" onClick={onCopyLink}>
          <IconLink size={15} />
          {copied === 'link' ? COPY.copied : COPY.copyLink}
        </button>
      )}
      <div className="memo-menu-sep" role="separator" />
      <button type="button" role="menuitem" className="memo-menu-item is-danger" onClick={onDelete}>
        <IconTrash size={15} />
        {COPY.deleteNote}
      </button>
      <div className="memo-menu-meta">
        <div>{wordCountLabel(noteCharCount(note.content))}</div>
        <div>
          {edited ? COPY.editedAt : COPY.writtenAt} {formatMonthDayTime(ts, now)}
        </div>
      </div>
    </div>
  );
}
