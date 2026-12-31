/** 知识库图标（M178-01）：24 网格 / 1.75 描边 / currentColor，统一走图标基座；独立文件守住 Icon.tsx 行数。 */
import { base, type IconProps } from './base.ts';

/** 折角文档页 + 两条正文线：知识库入口 */
export function IconDocs({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M6 3.5h7l4 4V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5.5a2 2 0 0 1 2-2Z" />
      <path d="M13 3.5V8h4" />
      <path d="M7 12h7M7 15.5h4.5" />
    </svg>
  );
}

export function IconPlus({ size = 14, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function IconGridView({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
    </svg>
  );
}

export function IconListView({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M9 6h11M9 12h11M9 18h11" />
      <circle cx="4.5" cy="6" r="1.35" fill="currentColor" stroke="none" />
      <circle cx="4.5" cy="12" r="1.35" fill="currentColor" stroke="none" />
      <circle cx="4.5" cy="18" r="1.35" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** 定位当前文档（准星） */
export function IconLocate({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <circle cx="12" cy="12" r="5.5" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <path d="M12 3v3.5M12 17.5V21M3 12h3.5M17.5 12H21" />
    </svg>
  );
}

/** 全部折叠 / 全部展开（两枚三角 + 两行，与大纲折叠共用） */
export function IconFold({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M5 6.5 9 9l-4 2.5zM5 14.5 9 17l-4 2.5z" fill="currentColor" stroke="none" />
      <path d="M12 9h7M12 17h7" />
    </svg>
  );
}
