import { useRef } from 'react';
import { COPY, wordCountLabel } from '../design/copy.ts';
import { formatMonthDayTime, noteCharCount, type NoteView } from '../domain/notes/view.ts';
import { openHistoryDialog } from '../domain/notes/historyOpen.ts';
import { IconCopy, IconEdit, IconHistory, IconLink, IconPin, IconTrash } from './Icon.tsx';
import { useMenuPopover } from './ui/useMenuPopover.ts';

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
  // 内嵌在卡片右上角：定位与外部点击由 MemoCard 托管，这里只管焦点与键盘
  const { onKeyDown } = useMenuPopover({
    open: true,
    onClose: () => onClose(),
    menuRef: ref,
    dismiss: false,
    closeOnTab: false,
  });

  const edited = (note.updatedAt ?? 0) - note.createdAt > 60_000;
  const ts = edited ? (note.updatedAt ?? note.createdAt) : note.createdAt;

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={COPY.cardMenu}
      className="memo-menu pop-in"
      onKeyDown={onKeyDown}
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
