/** 编辑器工具条图标（M71-03）：统一 16px 线性图标，颜色继承 currentColor，不引入图标依赖。 */
import type { ReactNode } from 'react';
import { SvgIcon } from '../../ui/SvgIcon.tsx';

function Glyph({ children }: { children: ReactNode }) {
  return (
    <SvgIcon width={16} height={16} strokeWidth={1.7} focusable={false}>
      {children}
    </SvgIcon>
  );
}

export function IconUndo() {
  return (
    <Glyph>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
    </Glyph>
  );
}

export function IconBold() {
  return (
    <Glyph>
      <path d="M7 5h6a3.5 3.5 0 0 1 0 7H7z" />
      <path d="M7 12h7a3.5 3.5 0 0 1 0 7H7z" />
    </Glyph>
  );
}

export function IconItalic() {
  return (
    <Glyph>
      <path d="M15 5h-6M14 19H8M14 5l-4 14" />
    </Glyph>
  );
}

export function IconStrike() {
  return (
    <Glyph>
      <path d="M5 12h14" />
      <path d="M16 7c-.6-1.6-2.2-2.5-4.2-2.5-2.3 0-4 1.2-4 3 0 1.4.9 2.3 2.6 2.9" />
      <path d="M8 17c.6 1.5 2.3 2.4 4.4 2.4 2.3 0 3.9-1.2 3.9-2.9 0-1-.4-1.7-1.2-2.2" />
    </Glyph>
  );
}

export function IconUnderline() {
  return (
    <Glyph>
      <path d="M7 4v7a5 5 0 0 0 10 0V4" />
      <path d="M5 20h14" />
    </Glyph>
  );
}

/** 清除格式（滚筒）：对齐飞书文档浮条图标语义 */
export function IconClearFormat() {
  return (
    <Glyph>
      <rect x="3" y="4" width="14" height="5" rx="1.2" />
      <path d="M17 6.5h3v5h-8v3" />
      <rect x="10" y="15" width="4" height="5" rx="1" />
    </Glyph>
  );
}

export function IconInlineCode() {
  return (
    <Glyph>
      <path d="m9 8-4 4 4 4M15 8l4 4-4 4" />
    </Glyph>
  );
}

/** 对齐方式图标（ADR-0063）：左 / 居中 / 右 / 两端 */
export function IconAlignLeft() {
  return (
    <Glyph>
      <path d="M4 6h16M4 12h11M4 18h14" />
    </Glyph>
  );
}

export function IconAlignCenter() {
  return (
    <Glyph>
      <path d="M4 6h16M6.5 12h11M5 18h14" />
    </Glyph>
  );
}

export function IconAlignRight() {
  return (
    <Glyph>
      <path d="M4 6h16M9 12h11M6 18h14" />
    </Glyph>
  );
}

export function IconAlignJustify() {
  return (
    <Glyph>
      <path d="M4 5h16M4 9.5h16M4 14.5h16M4 19h16" />
    </Glyph>
  );
}

export function IconBulletList() {
  return (
    <Glyph>
      <circle cx="5" cy="7" r="1" />
      <path d="M9 7h10" />
      <circle cx="5" cy="12" r="1" />
      <path d="M9 12h10" />
      <circle cx="5" cy="17" r="1" />
      <path d="M9 17h10" />
    </Glyph>
  );
}

export function IconOrderedList() {
  return (
    <Glyph>
      <path d="M10 6h11M10 12h11M10 18h11" />
      <path d="M4 6h1v4M4 10h2" />
      <path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1" />
    </Glyph>
  );
}

export function IconTaskList() {
  return (
    <Glyph>
      <rect x="3" y="5" width="6" height="6" rx="1" />
      <path d="m4.5 8 1.2 1.2 2.1-2.4" />
      <rect x="3" y="13" width="6" height="6" rx="1" />
      <path d="M12 8h9M12 16h9" />
    </Glyph>
  );
}

export function IconQuote() {
  return (
    <Glyph>
      <path d="M9 7H5a2 2 0 0 0-2 2v3h4v3H4" />
      <path d="M19 7h-4a2 2 0 0 0-2 2v3h4v3h-3" />
    </Glyph>
  );
}

export function IconCodeBlock() {
  return (
    <Glyph>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="m9 9-2 3 2 3M15 9l2 3-2 3" />
    </Glyph>
  );
}

export function IconLink() {
  return (
    <Glyph>
      <path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.2 1.2" />
      <path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1.2-1.2" />
    </Glyph>
  );
}

/** 链接浮条：编辑链接（铅笔） */
export function IconPencil() {
  return (
    <Glyph>
      <path d="M4 20h4L19 9l-4-4L4 16v4z" />
      <path d="m13.5 6.5 4 4" />
    </Glyph>
  );
}

/** 链接浮条：取消链接（断开链环） */
export function IconUnlink() {
  return (
    <Glyph>
      <path d="M9.5 14.5 7 17a3.5 3.5 0 0 1-5-5l2.5-2.5" />
      <path d="M14.5 9.5 17 7a3.5 3.5 0 0 1 5 5l-2.5 2.5" />
      <path d="m5 5 14 14" />
    </Glyph>
  );
}

/** 链接浮条：打开链接（外链） */
export function IconOpenLink() {
  return (
    <Glyph>
      <path d="M14 4h6v6" />
      <path d="M20 4 11 13" />
      <path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5" />
    </Glyph>
  );
}

export function IconImage() {
  return (
    <Glyph>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="8.5" cy="9.5" r="1.5" />
      <path d="m21 15-5-5L5 20" />
    </Glyph>
  );
}

export function IconFind() {
  return (
    <Glyph>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </Glyph>
  );
}

export function IconIndent() {
  return (
    <Glyph>
      <path d="M3 6h18M11 12h10M3 18h18" />
      <path d="m6 10 3 2-3 2" />
    </Glyph>
  );
}

export function IconOutdent() {
  return (
    <Glyph>
      <path d="M3 6h18M11 12h10M3 18h18" />
      <path d="m3 10 3 2-3 2" />
    </Glyph>
  );
}

export function IconWysiwyg() {
  return (
    <Glyph>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
    </Glyph>
  );
}

export function IconSource() {
  return (
    <Glyph>
      <path d="m8 6-6 6 6 6M16 6l6 6-6 6" />
      <path d="m14 4-4 16" />
    </Glyph>
  );
}

/** 块菜单「在下方添加」 */
export function IconPlus() {
  return (
    <Glyph>
      <path d="M12 5v14M5 12h14" />
    </Glyph>
  );
}

/** 块菜单「剪切」 */
export function IconCut() {
  return (
    <Glyph>
      <circle cx="6" cy="6" r="2.5" />
      <circle cx="6" cy="18" r="2.5" />
      <path d="M8 7.5 20 18M8 16.5 20 6" />
    </Glyph>
  );
}

/** 块菜单「复制」 */
export function IconCopy() {
  return (
    <Glyph>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V6a2 2 0 0 1 2-2h9" />
    </Glyph>
  );
}

/** 块菜单「删除」 */
export function IconTrash() {
  return (
    <Glyph>
      <path d="M4 7h16M10 11v6M14 11v6" />
      <path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12" />
      <path d="M9 7V4h6v3" />
    </Glyph>
  );
}