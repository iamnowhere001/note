/** 富文本命令工具栏：B / U / S / 无序列表 / 有序列表，供输入台与卡片编辑共用 */
import type { CSSProperties, ReactNode } from 'react';
import { COPY } from '../../design/copy.ts';
import { IconBold, IconBulletList, IconOrderedList, IconStrike, IconUnderline } from '../Icon.tsx';
import type { FormatCommand, FormatState } from './richSelection.ts';

interface Props {
  state: FormatState;
  onExec: (cmd: FormatCommand) => void;
  className?: string;
  style?: CSSProperties;
}

interface ButtonSpec {
  cmd: FormatCommand;
  label: string;
  icon: ReactNode;
}

const BUTTONS: ButtonSpec[] = [
  { cmd: 'bold', label: COPY.composerBold, icon: <IconBold size={16} /> },
  { cmd: 'underline', label: COPY.composerUnderline, icon: <IconUnderline size={16} /> },
  { cmd: 'strike', label: COPY.composerStrike, icon: <IconStrike size={16} /> },
  { cmd: 'bullet', label: COPY.composerBulletList, icon: <IconBulletList size={16} /> },
  { cmd: 'ordered', label: COPY.composerOrderedList, icon: <IconOrderedList size={16} /> },
];

export function RichFormatBar({ state, onExec, className, style }: Props) {
  return (
    <div
      className={className ? `rich-format-bar ${className}` : 'rich-format-bar'}
      role="toolbar"
      aria-label={COPY.composerFormat}
      style={style}
    >
      {BUTTONS.map((b) => (
        <button
          key={b.cmd}
          type="button"
          className="composer-tool composer-tool-icon"
          aria-label={b.label}
          title={b.label}
          aria-pressed={state[b.cmd]}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onExec(b.cmd)}
        >
          {b.icon}
        </button>
      ))}
    </div>
  );
}