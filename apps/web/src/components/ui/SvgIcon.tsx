import type { ReactNode } from 'react';

interface SvgIconProps {
  children: ReactNode;
  width?: number | string;
  height?: number | string;
  viewBox?: string;
  strokeWidth?: number;
  className?: string;
  focusable?: boolean;
  /** 父级已标记装饰性时可传 false，避免在 SVG 上重复输出 aria-hidden */
  ariaHidden?: boolean;
  fill?: string;
  stroke?: string;
}

/** 共享线性 SVG 外壳：统一 24 视图、圆头描边与 currentColor，尺寸与描边粗细由图标按语义覆盖。 */
export function SvgIcon({
  children,
  width = 16,
  height = 16,
  viewBox = '0 0 24 24',
  strokeWidth = 1.75,
  className,
  focusable,
  ariaHidden = true,
  fill = 'none',
  stroke = 'currentColor',
}: SvgIconProps) {
  return (
    <svg
      width={width}
      height={height}
      viewBox={viewBox}
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden={ariaHidden ? true : undefined}
      focusable={focusable}
    >
      {children}
    </svg>
  );
}
