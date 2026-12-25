/** 输入台「记下」与笔记编辑态「保存」共用的主题色主行动键：
 *  输入台为带图标与文案的长条胶囊，编辑态为同图标的方形键；禁用时退为安静纸片。 */
import { IconSend } from '../icons/Icon.tsx';

interface Props {
  shape: 'pill' | 'icon';
  /** 按钮文案（长条可见；方形仅作 aria-label 与 title） */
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
      {shape === 'pill' && <span className="composer-submit-label">{label}</span>}
    </button>
  );
}