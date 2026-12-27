/** 多选工具条（全部笔记页 / 标签页共用）：顶部计数与全选 / 完成，底部添加标签 / 复制 / 删除 */
import { COPY, tagSelectHeader } from '../../design/copy.ts';
import { IconCheck, IconCopy, IconTag, IconTrash } from '../icons/Icon.tsx';

interface HeadProps {
  count: number;
  allSelected: boolean;
  hasNotes: boolean;
  onToggleAll: () => void;
  onDone: () => void;
}

export function NoteSelectHead({ count, allSelected, hasNotes, onToggleAll, onDone }: HeadProps) {
  return (
    <div className="tag-select-head">
      <p className="tag-select-title tabular" aria-live="polite">
        {tagSelectHeader(count)}
      </p>
      <div className="tag-select-head-actions">
        <button type="button" className="tag-select-link" onClick={onToggleAll} disabled={!hasNotes}>
          {allSelected ? COPY.tagSelectNone : COPY.tagSelectAll}
        </button>
        <button type="button" className="tag-select-done" onClick={onDone}>
          {COPY.tagSelectDone}
        </button>
      </div>
    </div>
  );
}

interface BarProps {
  hasSelection: boolean;
  copied: boolean;
  onTag: () => void;
  onCopy: () => void;
  onDelete: () => void;
}

export function NoteSelectBar({ hasSelection, copied, onTag, onCopy, onDelete }: BarProps) {
  return (
    <div className="tag-select-bar" role="toolbar" aria-label={COPY.tagPageMultiSelect}>
      <button type="button" className="tag-select-act" onClick={onTag} disabled={!hasSelection}>
        <IconTag size={20} />
        <span>{COPY.composerTagAdd}</span>
      </button>
      <button type="button" className="tag-select-act" onClick={onCopy} disabled={!hasSelection}>
        {copied ? <IconCheck size={20} /> : <IconCopy size={20} />}
        <span>{copied ? COPY.copied : COPY.tagSelectCopy}</span>
      </button>
      <button type="button" className="tag-select-act is-danger" onClick={onDelete} disabled={!hasSelection}>
        <IconTrash size={20} />
        <span>{COPY.tagSelectDelete}</span>
      </button>
    </div>
  );
}
