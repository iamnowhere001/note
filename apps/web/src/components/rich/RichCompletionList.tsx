import { COPY } from '../../design/copy.ts';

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
    <ul id="rich-completion-listbox" role="listbox" aria-label={label} className="popover rich-popover w-72 z-30" style={{ left, top }}>
      {options.map((opt, i) => (
        <li
          key={opt.key}
          role="option"
          aria-selected={i === activeIndex}
          onMouseDown={(e) => {
            e.preventDefault();
            onPick(opt);
          }}
          onMouseEnter={() => onHover(i)}
          className={`popover-option ${i === activeIndex ? 'is-active' : ''}`}
        >
          <span className="truncate">{opt.label}</span>
          <span className={`shrink-0 ${opt.kind === 'mention' ? 'max-w-32 truncate' : 'tabular'}`}>{opt.meta}</span>
        </li>
      ))}
    </ul>
  );
}

export function completionListLabel(kind: 'tag' | 'mention'): string {
  return kind === 'tag' ? COPY.composerTagCompletion : COPY.mentionPickerLabel;
}