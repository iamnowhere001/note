import type { CSSProperties } from 'react';

export interface CompletionListOption {
  label: string;
  meta: string;
}

interface Props<T extends CompletionListOption> {
  options: readonly T[];
  activeIndex: number;
  label: string;
  onPick: (option: T) => void;
  onHover: (index: number) => void;
  id?: string;
  className?: string;
  style?: CSSProperties;
  optionKey: (option: T, index: number) => string;
  metaClassName: string | ((option: T) => string);
}

/** #标签 / @提及 / 搜索字段补全共用的 listbox 结构与鼠标交互 */
export function CompletionList<T extends CompletionListOption>({
  options,
  activeIndex,
  label,
  onPick,
  onHover,
  id,
  className,
  style,
  optionKey,
  metaClassName,
}: Props<T>) {
  return (
    <ul id={id} role="listbox" aria-label={label} className={className} style={style}>
      {options.map((opt, i) => (
        <li
          key={optionKey(opt, i)}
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
          <span className={typeof metaClassName === 'function' ? metaClassName(opt) : metaClassName}>
            {opt.meta}
          </span>
        </li>
      ))}
    </ul>
  );
}
