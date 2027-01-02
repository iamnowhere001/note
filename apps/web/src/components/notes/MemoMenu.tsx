import { lazy, Suspense, useRef } from 'react';
import { COPY, wordCountLabel } from '../../design/copy.ts';
import { formatMonthDayTime, noteCharCount, type NoteView } from '../../domain/notes/view.ts';
import { openHistoryDialog } from '../../domain/notes/historyOpen.ts';
import { IconCopy, IconEdit, IconHistory, IconLink, IconPin, IconTag, IconTrash } from '../icons/Icon.tsx';
import { TAG_SUGGEST_COPY } from '../../design/tagSuggestCopy.ts';
import { MenuItem, MenuSeparator, useInlineMenuKeyboard } from '../ui/Menu.tsx';
import { useMenuViewportPlacement } from '../../hooks/useMenuViewportPlacement.ts';

// 批注入口按需加载：关闭大模型增强时既不渲染菜单项，也不把批注内核带进首屏
const AnnotationMenuItemLazy = lazy(() =>
  import('./AnnotationMenuItem.tsx').then((m) => ({ default: m.AnnotationMenuItem })),
);

export type CopiedKind = 'content' | 'link' | null;

interface Props {
  note: NoteView;
  now: number;
  copied: CopiedKind;
  /** 未配置云端账号时不提供「复制链接」，避免复制出打不开的本机地址 */
  canCopyLink?: boolean;
  /** 时间线笔记提供：菜单里出现「请它批注 / 查看批注」（只进菜单，不做悬停按钮） */
  onAnnotate?: () => void;
  /** 标签建议就绪且正文非空时提供：菜单里出现「建议标签」（点了才加到卡片） */
  onSuggestTags?: () => void;
  onPin: () => void;
  onEdit: () => void;
  onCopyContent: () => void;
  onCopyLink: () => void;
  onDelete: () => void;
  onClose: () => void;
}

/** 笔记右上角「…」菜单：收拢笔记操作，底部展示字数与写于/编辑于时间（参考 flomo） */
export function MemoMenu({
  note,
  now,
  copied,
  canCopyLink = false,
  onAnnotate,
  onSuggestTags,
  onPin,
  onEdit,
  onCopyContent,
  onCopyLink,
  onDelete,
  onClose,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const placement = useMenuViewportPlacement(ref);
  // 内嵌在笔记右上角：定位与外部点击由 MemoCard 托管，这里只管焦点与键盘
  const onKeyDown = useInlineMenuKeyboard(ref, () => onClose(), false);

  const edited = (note.updatedAt ?? 0) - note.createdAt > 60_000;
  const ts = edited ? (note.updatedAt ?? note.createdAt) : note.createdAt;

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={COPY.cardMenu}
      className={`memo-menu pop-in${placement.up ? ' is-up' : ''}`}
      style={placement.maxHeight !== undefined ? { maxHeight: placement.maxHeight, overflowY: 'auto' } : undefined}
      onKeyDown={onKeyDown}
    >
      <MenuItem className="memo-menu-item" icon={<IconPin size={16} />} onClick={onPin}>
        {note.pinned ? COPY.unpin : COPY.pin}
      </MenuItem>
      <MenuItem className="memo-menu-item" icon={<IconEdit size={16} />} onClick={onEdit}>
        {COPY.edit}
      </MenuItem>
      <MenuItem
        className="memo-menu-item"
        icon={<IconHistory size={16} />}
        onClick={() => {
          onClose();
          openHistoryDialog(note.id);
        }}
      >
        {COPY.historyTitle}
      </MenuItem>
      <MenuItem className="memo-menu-item" icon={<IconCopy size={16} />} onClick={onCopyContent}>
        {copied === 'content' ? COPY.copied : COPY.copyContent}
      </MenuItem>
      {canCopyLink && (
        <MenuItem className="memo-menu-item" icon={<IconLink size={16} />} onClick={onCopyLink}>
          {copied === 'link' ? COPY.copied : COPY.copyLink}
        </MenuItem>
      )}
      {onSuggestTags && (
        <MenuItem className="memo-menu-item" icon={<IconTag size={16} />} onClick={onSuggestTags}>
          {TAG_SUGGEST_COPY.menu}
        </MenuItem>
      )}
      {onAnnotate && (
        <Suspense fallback={null}>
          <AnnotationMenuItemLazy noteId={note.id} content={note.content} onPick={onAnnotate} />
        </Suspense>
      )}
      <MenuSeparator className="memo-menu-sep" />
      <MenuItem className="memo-menu-item" danger icon={<IconTrash size={16} />} onClick={onDelete}>
        {COPY.deleteNote}
      </MenuItem>
      <div className="memo-menu-meta">
        <div>{wordCountLabel(noteCharCount(note.content))}</div>
        <div>
          {edited ? COPY.editedAt : COPY.writtenAt} {formatMonthDayTime(ts, now)}
        </div>
      </div>
    </div>
  );
}
