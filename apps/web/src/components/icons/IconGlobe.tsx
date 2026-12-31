/** 地球图标（设置 · 网络与隐私）：24 网格 / 1.75 描边 / currentColor，统一走图标基座。 */
import { base, type IconProps } from './base.ts';

export function IconGlobe({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17" />
      <path d="M12 3.5c2.4 2.3 3.6 5.2 3.6 8.5S14.4 18.2 12 20.5C9.6 18.2 8.4 15.3 8.4 12S9.6 5.8 12 3.5Z" />
    </svg>
  );
}
