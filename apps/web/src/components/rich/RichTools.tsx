/** 输入台与笔记编辑态共用的编辑器工具行：# 标签 / 图片 / Aa 格式 / 无序列表 / 有序列表 / @ 提及。
 *  额外按钮（如输入台的时间胶囊）通过 children 追加在 @ 之后。 */
import type { ReactNode } from 'react';
import { COPY } from '../../design/copy.ts';
import { IconAt, IconBulletList, IconFormat, IconImage, IconOrderedList } from '../icons/Icon.tsx';
import type { FormatCommand, FormatState } from './richSelection.ts';

interface Props {
  state: FormatState;
  formatOpen: boolean;
  onToggleFormat: () => void;
  onExec: (cmd: FormatCommand) => void;
  onInsertTag: () => void;
  onInsertMention: () => void;
  onPickImage?: () => void;
  imageDisabled?: boolean;
  children?: ReactNode;
}

export function RichTools({
  state,
  formatOpen,
  onToggleFormat,
  onExec,
  onInsertTag,
  onInsertMention,
  onPickImage,
  imageDisabled = false,
  children,
}: Props) {
  return (
    <div className="composer-tools flex items-center text-[12px] text-[var(--ink-muted)]">
      <button
        type="button"
        onClick={onInsertTag}
        className="composer-tool composer-tool-icon composer-tool-tag"
        title={COPY.composerAddTag}
        aria-label={COPY.composerAddTag}
      >
        <span className="text-[20px] font-medium leading-none" aria-hidden="true">
          #
        </span>
      </button>
      {onPickImage && (
        <button
          type="button"
          onClick={onPickImage}
          className="composer-tool composer-tool-icon"
          title={COPY.composerAddImage}
          aria-label={COPY.composerAddImage}
          disabled={imageDisabled}
        >
          <IconImage size={20} />
        </button>
      )}
      <span className="composer-tool-sep mx-1.5 h-4 w-px shrink-0 bg-[var(--line-soft)]" aria-hidden="true" />
      <button
        type="button"
        aria-pressed={formatOpen}
        onClick={onToggleFormat}
        className="composer-tool composer-tool-icon"
        title={COPY.composerFormat}
        aria-label={COPY.composerFormat}
      >
        <IconFormat size={20} />
      </button>
      <button
        type="button"
        aria-pressed={state.bullet}
        onClick={() => onExec('bullet')}
        className="composer-tool composer-tool-icon"
        title={COPY.composerBulletList}
        aria-label={COPY.composerBulletList}
      >
        <IconBulletList size={20} />
      </button>
      <button
        type="button"
        aria-pressed={state.ordered}
        onClick={() => onExec('ordered')}
        className="composer-tool composer-tool-icon composer-tool-ordered"
        title={COPY.composerOrderedList}
        aria-label={COPY.composerOrderedList}
      >
        <IconOrderedList size={20} />
      </button>
      <span className="composer-tool-sep mx-1.5 h-4 w-px shrink-0 bg-[var(--line-soft)]" aria-hidden="true" />
      <button
        type="button"
        onClick={onInsertMention}
        className="composer-tool composer-tool-icon"
        title={COPY.composerMention}
        aria-label={COPY.composerMention}
      >
        <IconAt size={20} />
      </button>
      {children}
    </div>
  );
}