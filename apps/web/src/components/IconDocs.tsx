/** 知识库入口图标（M68-01）：与 Icon.tsx 同风格（1.75px 描边、currentColor）；独立文件避免 Icon.tsx 触达行数基线。 */
interface IconDocsProps {
  size?: number;
  className?: string;
}

export function IconDocs({ size = 16, className }: IconDocsProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      <path d="M5 4.5h7.5a2.5 2.5 0 0 1 2.5 2.5v12.5H7a2 2 0 0 1-2-2V4.5Z" />
      <path d="M5 16.5a2 2 0 0 1 2-2h8" />
      <path d="M15 8.5h4M15 12h4" />
    </svg>
  );
}

export function IconPlus({ size = 14, className }: IconDocsProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

/** 定位当前文档（准星） */
export function IconLocate({ size = 15, className }: IconDocsProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      <circle cx="12" cy="12" r="5.5" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <path d="M12 3v3.5M12 17.5V21M3 12h3.5M17.5 12H21" />
    </svg>
  );
}

/** 全部折叠 / 全部展开（列表 + 折叠箭头） */
export function IconFold({ size = 15, className }: IconDocsProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      <path d="M4 6.5h16M4 12h9M4 17.5h16" />
      <path d="m17 9.5 2.5 2.5-2.5 2.5" />
    </svg>
  );
}
