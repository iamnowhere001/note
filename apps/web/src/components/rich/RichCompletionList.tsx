import { COPY } from '../../design/copy.ts';
import { CompletionList } from '../ui/CompletionList.tsx';

export interface PopoverOption {
  key: string;
  kind: 'tag' | 'mention';
  label: string;
  meta: string;
  /** 标签补全：标签名；提及补全：提及标签 */
  insert: string;
  noteId?: string;
}

interface Props {
  options: PopoverOption[];
  activeIndex: number;
  left: number;
  top: number;
  label: string;
  onPick: (opt: PopoverOption) => void;
  onHover: (index: number) => void;
}

/** 编辑器光标处的 #标签 / @提及 补全列表（位置跟随光标） */
export function RichCompletionList({ options, activeIndex, left, top, label, onPick, onHover }: Props) {
  return (
    <CompletionList
      id="rich-completion-listbox"
      className="popover rich-popover w-72 z-30"
      style={{ left, top }}
      label={label}
      options={options}
      activeIndex={activeIndex}
      optionKey={(opt) => opt.key}
      metaClassName={(opt) => `shrink-0 ${opt.kind === 'mention' ? 'max-w-32 truncate' : 'tabular'}`}
      onPick={onPick}
      onHover={onHover}
    />
  );
}

export function completionListLabel(kind: 'tag' | 'mention'): string {
  return kind === 'tag' ? COPY.composerTagCompletion : COPY.mentionPickerLabel;
}