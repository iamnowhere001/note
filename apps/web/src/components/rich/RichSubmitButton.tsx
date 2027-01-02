/** 输入台「记下」与笔记编辑态「保存」共用的主题色主行动键：
 *  仅显示纸飞机图标，label 用作无障碍名称与悬停提示；禁用时退为安静纸片。 */
import { IconSend } from '../icons/Icon.tsx';

interface Props {
  shape: 'pill' | 'icon';
  /** 按钮的无障碍名称（可见区只有图标） */
  label: string;
  onClick: () => void;
  disabled?: boolean;
  title?: string;
  /** 发送成功的回弹动画 */
  sent?: boolean;
  /** 保留各输入框既有选择器（composer-send / memo-edit-send） */
  className?: string;
}

export function RichSubmitButton({ shape, label, onClick, disabled = false, title, sent = false, className }: Props) {
  const classes = ['composer-submit', `composer-submit-${shape}`];
  if (sent) classes.push('is-sent');
  if (className) classes.push(className);
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={title ?? label}
      className={classes.join(' ')}
    >
      <IconSend size={shape === 'pill' ? 18 : 17} />
    </button>
  );
}
