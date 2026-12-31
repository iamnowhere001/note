/** 线性图标基座（M178-01）：24 网格、1.75 描边、currentColor，无外部依赖。 */
export interface IconProps {
  size?: number;
  className?: string;
}

export const ICON_STROKE = 1.75;

/** 图标公共属性；`strokeWidth` 仅用于少量经规范允许的光学例外（见 docs/design/icon-system.md）。 */
export function base(size: number, strokeWidth: number = ICON_STROKE) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    focusable: false,
  };
}
