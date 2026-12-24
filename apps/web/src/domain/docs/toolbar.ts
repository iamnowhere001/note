/** 编辑工具条激活态纯函数（P0-5）：从当前块、祖先链与行内标记名推导，不依赖编辑器实例，可单测。 */
export type ToolbarBlock = 'paragraph' | 'h1' | 'h2' | 'h3' | 'bullet' | 'ordered' | 'quote' | 'code';

export interface ToolbarState {
  block: ToolbarBlock;
  bold: boolean;
  italic: boolean;
  inlineCode: boolean;
}

export const EMPTY_TOOLBAR_STATE: ToolbarState = { block: 'paragraph', bold: false, italic: false, inlineCode: false };

export interface BlockNames {
  /** 光标所在文本块节点名（paragraph / heading / code_block …） */
  current: string;
  /** heading 的 level（其余节点忽略） */
  level?: number;
  /** 从内到外的祖先节点名，不含当前节点（如 ['bullet_list', 'list_item']） */
  ancestors: readonly string[];
}

export function resolveToolbarBlock({ current, level, ancestors }: BlockNames): ToolbarBlock {
  if (current === 'code_block' || current === 'fence') return 'code';
  if (current === 'heading') {
    const n = level ?? 1;
    return n <= 1 ? 'h1' : n === 2 ? 'h2' : 'h3';
  }
  for (const a of ancestors) {
    if (a === 'blockquote') return 'quote';
    if (a === 'bullet_list') return 'bullet';
    if (a === 'ordered_list') return 'ordered';
  }
  return 'paragraph';
}

export function resolveToolbarMarks(names: readonly string[]): Pick<ToolbarState, 'bold' | 'italic' | 'inlineCode'> {
  return { bold: names.includes('strong'), italic: names.includes('emphasis'), inlineCode: names.includes('inlineCode') };
}

export function sameToolbarState(a: ToolbarState, b: ToolbarState): boolean {
  return a.block === b.block && a.bold === b.bold && a.italic === b.italic && a.inlineCode === b.inlineCode;
}