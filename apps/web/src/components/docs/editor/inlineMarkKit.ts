/** 行内格式 mark 与命令插件注册（M104-01）：所见即所得编辑器一次挂载。 */
import type { Editor } from '@milkdown/kit/core';
import { inlineMarksRemarkPlugin, textBgSchema, textColorSchema, underlineSchema } from './inlineMarkSchema.ts';
import {
  clearInlineFormattingCommand,
  resetInlineColorsCommand,
  setTextBgCommand,
  setTextColorCommand,
  toggleUnderlineCommand,
} from './inlineMarkCommands.ts';

export function useInlineMarks(editor: Editor): Editor {
  return editor
    .use(inlineMarksRemarkPlugin)
    .use(underlineSchema)
    .use(textColorSchema)
    .use(textBgSchema)
    .use(toggleUnderlineCommand)
    .use(setTextColorCommand)
    .use(setTextBgCommand)
    .use(resetInlineColorsCommand)
    .use(clearInlineFormattingCommand);
}
