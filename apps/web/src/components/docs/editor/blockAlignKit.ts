/** 块级对齐插件注册（ADR-0063）：remark 解析、段落 / 标题 schema 与命令一次挂载。 */
import type { Editor } from '@milkdown/kit/core';
import { alignedHeadingSchema, alignedParagraphSchema, blockAlignRemarkPlugin } from './blockAlignSchema.ts';
import { setBlockAlignCommand } from './blockAlignCommands.ts';

export function useBlockAlign(editor: Editor): Editor {
  return editor
    .use(blockAlignRemarkPlugin)
    .use(alignedParagraphSchema)
    .use(alignedHeadingSchema)
    .use(setBlockAlignCommand);
}
