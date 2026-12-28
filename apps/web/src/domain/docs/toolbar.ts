/** 编辑工具条激活态纯函数（P0-5 / M71-03）：从当前块、祖先链与行内标记名推导，不依赖编辑器实例，可单测。 */
export type ToolbarBlock = 'paragraph' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'bullet' | 'ordered' | 'task' | 'quote' | 'code';

import { normalizeHexColor } from './inlineMarks.ts';
import type { BlockAlign } from './blockAlign.ts';

export type InlineFormat = 'bold' | 'italic' | 'strike' | 'inline-code' | 'underline';

/** 当前选区生效的字体颜色 / 背景颜色（#rrggbb 小写；未设置为 null） */
export type InlineColorState = {
  textColor: string | null;
  textBg: string | null;
};

export interface ToolbarState {
  block: ToolbarBlock;
  /** 当前块对齐（ADR-0063）：默认左对齐 */
  align: BlockAlign;
  bold: boolean;
  italic: boolean;
  strike: boolean;
  inlineCode: boolean;
  underline: boolean;
  textColor: string | null;
  textBg: string | null;
  canUndo: boolean;
  canRedo: boolean;
}

export const EMPTY_TOOLBAR_STATE: ToolbarState = {
  block: 'paragraph',
  align: 'left',
  bold: false,
  italic: false,
  strike: false,
  inlineCode: false,
  underline: false,
  textColor: null,
  textBg: null,
  canUndo: false,
  canRedo: false,
};

export interface BlockNames {
  /** 光标所在文本块节点名（paragraph / heading / code_block …） */
  current: string;
  /** heading 的 level（其余节点忽略） */
  level?: number;
  /** 从内到外的祖先节点名，不含当前节点（如 ['bullet_list', 'list_item']） */
  ancestors: readonly string[];
  /** 是否位于任务列表项内（GFM list_item.attrs.checked 非空） */
  task?: boolean;
}

export function resolveToolbarBlock({ current, level, ancestors, task = false }: BlockNames): ToolbarBlock {
  if (current === 'code_block' || current === 'fence') return 'code';
  if (current === 'heading') {
    const n = level ?? 1;
    return n <= 1 ? 'h1' : n === 2 ? 'h2' : n === 3 ? 'h3' : n === 4 ? 'h4' : 'h5';
  }
  for (const a of ancestors) {
    if (a === 'blockquote') return 'quote';
    if (a === 'bullet_list') return task ? 'task' : 'bullet';
    if (a === 'ordered_list') return 'ordered';
  }
  return 'paragraph';
}

export function resolveToolbarMarks(
  names: readonly string[],
): Pick<ToolbarState, 'bold' | 'italic' | 'strike' | 'inlineCode' | 'underline'> {
  return {
    bold: names.includes('strong'),
    italic: names.includes('emphasis'),
    strike: names.includes('strike_through'),
    inlineCode: names.includes('inlineCode'),
    underline: names.includes('underline'),
  };
}

/** 从行内标记列表取 textColor / textBg 的颜色（非法值视为未设置） */
export function resolveToolbarColors(
  marks: readonly { type: { name: string }; attrs: Record<string, unknown> }[],
): InlineColorState {
  const colorOf = (name: string): string | null => {
    const raw = marks.find((m) => m.type.name === name)?.attrs.color;
    return typeof raw === 'string' ? normalizeHexColor(raw) : null;
  };
  return { textColor: colorOf('textColor'), textBg: colorOf('textBg') };
}

export function sameToolbarState(a: ToolbarState, b: ToolbarState): boolean {
  return (
    a.block === b.block &&
    a.align === b.align &&
    a.bold === b.bold &&
    a.italic === b.italic &&
    a.strike === b.strike &&
    a.inlineCode === b.inlineCode &&
    a.underline === b.underline &&
    a.textColor === b.textColor &&
    a.textBg === b.textBg &&
    a.canUndo === b.canUndo &&
    a.canRedo === b.canRedo
  );
}