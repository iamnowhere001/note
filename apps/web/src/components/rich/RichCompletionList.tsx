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
  /** 贴底停靠（M195-01）：不给内联坐标，由样式表锚在底部工具行上方（Android 输入浮层用，避免补全列表盖住发送键） */
  dock?: boolean;
}

/** 编辑器光标处的 #标签 / @提及 补全列表（位置跟随光标） */
export function RichCompletionList({ options, activeIndex, left, top, label, onPick, onHover, dock = false }: Props) {
  return (
    <CompletionList
      id="rich-completion-listbox"
      className={dock ? 'popover rich-popover rich-popover-docked w-72 z-30' : 'popover rich-popover w-72 z-30'}
      style={dock ? undefined : { left, top }}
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