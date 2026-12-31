/** 编辑器工具条图标（M178-01）：与全站共用 24 网格 / 1.75 描边 / currentColor；重复图标直接复用共享图标。 */
import type { ReactNode } from 'react';
import { base, type IconProps } from '../../icons/base.ts';

function Glyph({ children, size = 16, className }: { children: ReactNode } & IconProps) {
  return (
    <svg {...base(size)} className={className}>
      {children}
    </svg>
  );
}

export {
  IconBold,
  IconUnderline,
  IconStrike,
  IconBulletList,
  IconOrderedList,
  IconCopy,
  IconTrash,
  IconImage,
  IconLink,
  IconEdit as IconPencil,
  IconSearch as IconFind,
} from '../../icons/Icon.tsx';
export { IconPlus } from '../../icons/IconDocs.tsx';

export function IconUndo({ size = 16, className }: IconProps = {}) {
  return (
    <Glyph size={size} className={className}>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
    </Glyph>
  );
}

export function IconItalic({ size = 16, className }: IconProps = {}) {
  return (
    <Glyph size={size} className={className}>
      <path d="M15 5h-6M14 19H8M14 5l-4 14" />
    </Glyph>
  );
}

/** 清除格式（滚筒）：对齐飞书文档浮条图标语义 */
export function IconClearFormat({ size = 16, className }: IconProps = {}) {
  return (
    <Glyph size={size} className={className}>
      <rect x="3" y="4" width="14" height="5" rx="1.2" />
      <path d="M17 6.5h3v5h-8v3" />
      <rect x="10" y="15" width="4" height="5" rx="1" />
    </Glyph>
  );
}

export function IconInlineCode({ size = 16, className }: IconProps = {}) {
  return (
    <Glyph size={size} className={className}>
      <path d="m9 8-4 4 4 4M15 8l4 4-4 4" />
    </Glyph>
  );
}

/** 对齐方式图标（ADR-0063）：左 / 居中 / 右 / 两端 */
export function IconAlignLeft({ size = 16, className }: IconProps = {}) {
  return (
    <Glyph size={size} className={className}>
      <path d="M4 6h16M4 12h11M4 18h14" />
    </Glyph>
  );
}

export function IconAlignCenter({ size = 16, className }: IconProps = {}) {
  return (
    <Glyph size={size} className={className}>
      <path d="M4 6h16M6.5 12h11M5 18h14" />
    </Glyph>
  );
}

export function IconAlignRight({ size = 16, className }: IconProps = {}) {
  return (
    <Glyph size={size} className={className}>
      <path d="M4 6h16M9 12h11M6 18h14" />
    </Glyph>
  );
}

export function IconAlignJustify({ size = 16, className }: IconProps = {}) {
  return (
    <Glyph size={size} className={className}>
      <path d="M4 5h16M4 9.5h16M4 14.5h16M4 19h16" />
    </Glyph>
  );
}

export function IconTaskList({ size = 16, className }: IconProps = {}) {
  return (
    <Glyph size={size} className={className}>
      <rect x="3" y="5" width="6" height="6" rx="1.2" />
      <path d="m4.6 8 1.2 1.2 2.1-2.5" />
      <rect x="3" y="13" width="6" height="6" rx="1.2" />
      <path d="M12 8h9M12 16h9" />
    </Glyph>
  );
}

export function IconQuote({ size = 16, className }: IconProps = {}) {
  return (
    <Glyph size={size} className={className}>
      <path d="M9 7H5a2 2 0 0 0-2 2v3h4v3H4" />
      <path d="M19 7h-4a2 2 0 0 0-2 2v3h4v3h-3" />
    </Glyph>
  );
}

export function IconCodeBlock({ size = 16, className }: IconProps = {}) {
  return (
    <Glyph size={size} className={className}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="m9 9-2 3 2 3M15 9l2 3-2 3" />
    </Glyph>
  );
}

/** 链接浮条：取消链接（断开链环） */
export function IconUnlink({ size = 16, className }: IconProps = {}) {
  return (
    <Glyph size={size} className={className}>
      <path d="M9.5 14.5 7.5 16.5a3.5 3.5 0 0 1-4.9-4.9L4.5 9.7" />
      <path d="M14.5 9.5 16.5 7.5a3.5 3.5 0 0 1 4.9 4.9l-1.9 1.9" />
      <path d="m5 5 14 14" />
    </Glyph>
  );
}

/** 链接浮条：打开链接（外链） */
export function IconOpenLink({ size = 16, className }: IconProps = {}) {
  return (
    <Glyph size={size} className={className}>
      <path d="M14 4h6v6" />
      <path d="M20 4 11 13" />
      <path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5" />
    </Glyph>
  );
}

export function IconIndent({ size = 16, className }: IconProps = {}) {
  return (
    <Glyph size={size} className={className}>
      <path d="M3 6h18M11 12h10M3 18h18" />
      <path d="m6 10 3 2-3 2" />
    </Glyph>
  );
}

export function IconOutdent({ size = 16, className }: IconProps = {}) {
  return (
    <Glyph size={size} className={className}>
      <path d="M3 6h18M11 12h10M3 18h18" />
      <path d="m3 10 3 2-3 2" />
    </Glyph>
  );
}

export function IconWysiwyg({ size = 16, className }: IconProps = {}) {
  return (
    <Glyph size={size} className={className}>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
    </Glyph>
  );
}

export function IconSource({ size = 16, className }: IconProps = {}) {
  return (
    <Glyph size={size} className={className}>
      <path d="m8 6-5 6 5 6M16 6l5 6-5 6" />
      <path d="m14 4-4 16" />
    </Glyph>
  );
}

/** 块菜单「剪切」 */
export function IconCut({ size = 16, className }: IconProps = {}) {
  return (
    <Glyph size={size} className={className}>
      <circle cx="6" cy="6" r="2.5" />
      <circle cx="6" cy="18" r="2.5" />
      <path d="M8 7.5 20 18M8 16.5 20 6" />
    </Glyph>
  );
}
