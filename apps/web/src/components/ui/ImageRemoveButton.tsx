/** 图片缩略图右上角的移除按钮：输入台、编辑附件条与快捷小窗共用同一外观。 */
import { COPY } from '../../design/copy.ts';

const DEFAULT_CLASS =
  'composer-image-remove absolute top-0.5 right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--ink)]/70 text-[11px] leading-none text-[var(--bg)]';

interface Props {
  onClick: () => void;
  ariaLabel?: string;
}

export function ImageRemoveButton({ onClick, ariaLabel = COPY.composerRemoveImage }: Props) {
  return (
    <button type="button" onClick={onClick} aria-label={ariaLabel} className={DEFAULT_CLASS}>
      ×
    </button>
  );
}
