/** 富文本、@提及与原图查看器图标（M178-01 自 Icon.tsx 拆出，经 Icon.tsx 统一再导出）。 */
import { base, type IconProps } from './base.ts';

/* ---------- 富文本编辑与 @提及 ---------- */

export function IconBold({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size, 2)} className={className}>
      <path d="M8 5.5h4.5a3.2 3.2 0 0 1 0 6.4H8zM8 11.9h5.4a3.3 3.3 0 0 1 0 6.6H8z" />
    </svg>
  );
}

export function IconUnderline({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M7.5 5.5v6a4.5 4.5 0 0 0 9 0v-6M6 19.5h12" />
    </svg>
  );
}

export function IconStrike({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M16.4 8.3c-.6-1.7-2.2-2.8-4.4-2.8-2.3 0-3.9 1.2-3.9 3 0 1.1.5 1.9 1.7 2.5M7.6 15.7c.6 1.8 2.3 2.8 4.5 2.8 2.3 0 4-1.2 4-3 0-.9-.3-1.6-1-2.1M4.5 12h15" />
    </svg>
  );
}

export function IconBulletList({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M9 6.5h11M9 12h11M9 17.5h11" />
      <circle cx="4.5" cy="6.5" r="1.35" fill="currentColor" stroke="none" />
      <circle cx="4.5" cy="12" r="1.35" fill="currentColor" stroke="none" />
      <circle cx="4.5" cy="17.5" r="1.35" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconOrderedList({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M10.5 6.5h9.5M10.5 12h9.5M10.5 17.5h9.5" />
      <path
        d="M4.1 5.8 5.3 4.8v3.5M4 8.3h2.6M4 11.1c.1-.5.5-.8 1.1-.8.6 0 1.1.4 1.1.9 0 .7-.7 1.3-2.2 2.2h2.3M4 16.7c.2-.4.6-.7 1.2-.7.6 0 1 .3 1 .8 0 .4-.3.7-.8.8.5.1.9.4.9.9 0 .6-.5 1-1.2 1-.5 0-.9-.2-1.2-.5"
        strokeWidth={1.55}
      />
    </svg>
  );
}

/** 分割线（独占一行的 `---`） */
export function IconDivider({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M4 12h4M10 12h4M16 12h4" />
    </svg>
  );
}

export function IconFormat({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="m4.5 18 4.2-12h1.2l4.2 12M6.2 14h6" />
      <path d="M15.4 13.2c.4-.8 1.1-1.2 2-1.2 1.3 0 2 .8 2 2.1V18M19.4 15.6c-1.8 0-3 .5-3 1.5 0 .7.5 1.1 1.3 1.1.9 0 1.7-.6 1.7-1.6Z" />
    </svg>
  );
}

export function IconAt({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M15.2 12v1.3a2.2 2.2 0 0 0 4.4 0V12a7.6 7.6 0 1 0-3 6.1" />
    </svg>
  );
}

/** 六点拖动把手（标签排序弹窗与文档块把手共用） */
export function IconGrip({ size = 14, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <g fill="currentColor" stroke="none">
        <circle cx="9" cy="6" r="1.8" />
        <circle cx="15" cy="6" r="1.8" />
        <circle cx="9" cy="12" r="1.8" />
        <circle cx="15" cy="12" r="1.8" />
        <circle cx="9" cy="18" r="1.8" />
        <circle cx="15" cy="18" r="1.8" />
      </g>
    </svg>
  );
}

/** 放大（原图查看器底栏） */
export function IconZoomIn({ size = 18, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M10.5 7.5v6M7.5 10.5h6M15.5 15.5 20 20" />
    </svg>
  );
}

/** 缩小（原图查看器底栏） */
export function IconZoomOut({ size = 18, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M7.5 10.5h6M15.5 15.5 20 20" />
    </svg>
  );
}

/** 顺时针旋转（原图查看器底栏） */
export function IconRotate({ size = 18, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M20 11a8 8 0 1 1-2.6-5.9L20 7" />
      <path d="M20 3.5V7h-3.5" />
    </svg>
  );
}

/** 还原到适应窗口（原图查看器底栏） */
export function IconFit({ size = 18, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15" />
    </svg>
  );
}
