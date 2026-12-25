/** 块类型面板元数据（M93-01）：块菜单类型网格与选区样式下拉共用同一份顺序与文案（文案取自 docsCopy）。 */
import { DOCS_COPY } from '../../design/docsCopy.ts';
import type { ToolbarBlock } from './toolbar.ts';

export interface BlockPaletteItem {
  kind: ToolbarBlock;
  label: string;
}

/** 顺序对齐参考截图：正文、H1–H5，其后有序 / 无序 / 任务 / 代码块 / 引用 */
export const BLOCK_PALETTE: readonly BlockPaletteItem[] = [
  { kind: 'paragraph', label: DOCS_COPY.docsToolbarParagraph },
  { kind: 'h1', label: DOCS_COPY.docsSlashHeading1 },
  { kind: 'h2', label: DOCS_COPY.docsSlashHeading2 },
  { kind: 'h3', label: DOCS_COPY.docsSlashHeading3 },
  { kind: 'h4', label: DOCS_COPY.docsSlashHeading4 },
  { kind: 'h5', label: DOCS_COPY.docsSlashHeading5 },
  { kind: 'ordered', label: DOCS_COPY.docsSlashOrderedList },
  { kind: 'bullet', label: DOCS_COPY.docsSlashBulletList },
  { kind: 'task', label: DOCS_COPY.docsTaskList },
  { kind: 'code', label: DOCS_COPY.docsSlashCodeBlock },
  { kind: 'quote', label: DOCS_COPY.docsSlashQuote },
];

/** 块菜单两行网格：第一行文本类（T / H1–H5），第二行列表与引用类 */
export const BLOCK_GRID_ROWS: readonly (readonly BlockPaletteItem[])[] = [BLOCK_PALETTE.slice(0, 6), BLOCK_PALETTE.slice(6)];

export function blockPaletteLabel(kind: ToolbarBlock): string {
  return BLOCK_PALETTE.find((item) => item.kind === kind)?.label ?? DOCS_COPY.docsToolbarParagraph;
}
