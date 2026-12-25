import type { ReactNode } from 'react';
import { IconChevron } from '../icons/Icon.tsx';

interface Props {
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  /** sm：页头工具条里的紧凑下拉（36px）；md：默认控件高度（38px，用于设置行等） */
  size?: 'sm' | 'md';
  autoFocus?: boolean;
  children: ReactNode;
}

/** 统一的下拉选择：原生 select + 自绘箭头，尺寸走 --control-* 令牌（规范见 docs/design/design-system.md） */
export function SelectField({ value, onChange, ariaLabel, size = 'md', autoFocus = false, children }: Props) {
  return (
    <span className="select-wrap">
      <select
        aria-label={ariaLabel}
        className={`field field-select${size === 'sm' ? ' field-sm' : ''}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoFocus={autoFocus}
      >
        {children}
      </select>
      <IconChevron size={13} className="select-chevron" />
    </span>
  );
}
