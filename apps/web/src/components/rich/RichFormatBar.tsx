/** 富文本命令工具栏：B / U / S / 无序列表 / 有序列表 / 分割线，供输入台、笔记编辑与选区浮条共用 */
import type { CSSProperties, ReactNode } from 'react';
import { COPY } from '../../design/copy.ts';
import { IconBold, IconBulletList, IconDivider, IconOrderedList, IconStrike, IconUnderline } from '../icons/Icon.tsx';
import type { FormatCommand, FormatState } from './richSelection.ts';

interface Props {
  state: FormatState;
  onExec: (cmd: FormatCommand) => void;
  /** 插入一条 `---` 分割线（光标处新建一行） */
  onDivider?: () => void;
  className?: string;
  style?: CSSProperties;
}

interface ButtonSpec {
  cmd: FormatCommand;
  label: string;
  icon: ReactNode;
}

const BUTTONS: ButtonSpec[] = [
  { cmd: 'bold', label: COPY.composerBold, icon: <IconBold size={19} /> },
  { cmd: 'underline', label: COPY.composerUnderline, icon: <IconUnderline size={19} /> },
  { cmd: 'strike', label: COPY.composerStrike, icon: <IconStrike size={19} /> },
  { cmd: 'bullet', label: COPY.composerBulletList, icon: <IconBulletList size={19} /> },
  { cmd: 'ordered', label: COPY.composerOrderedList, icon: <IconOrderedList size={19} /> },
];

export function RichFormatBar({ state, onExec, onDivider, className, style }: Props) {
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
      {onDivider && (
        <button
          type="button"
          className="composer-tool composer-tool-icon"
          aria-label={COPY.composerDivider}
          title={COPY.composerDivider}
          onMouseDown={(e) => e.preventDefault()}
          onClick={onDivider}
        >
          <IconDivider size={19} />
        </button>
      )}
    </div>
  );
}