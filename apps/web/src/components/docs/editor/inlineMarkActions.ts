/** 选区浮条行内格式动作（M104-01）：点击后执行命令并把焦点还给编辑器。 */
import type { InlineFormat } from '../../../domain/docs/toolbar.ts';
import { applyInlineFormat } from './editorCommands.ts';
import {
  clearInlineFormattingCommand,
  resetInlineColorsCommand,
  setTextBgCommand,
  setTextColorCommand,
} from './inlineMarkCommands.ts';

export interface InlineMarkActions {
  onFormat: (kind: InlineFormat) => void;
  onTextColor: (color: string | null) => void;
  onTextBg: (color: string | null) => void;
  onRestoreColors: () => void;
  onClearFormat: () => void;
}

export function createInlineMarkActions(focusView: () => void): InlineMarkActions {
  return {
    onFormat: (kind) => {
      applyInlineFormat(kind);
      focusView();
    },
    onTextColor: (color) => {
      setTextColorCommand.run({ color });
      focusView();
    },
    onTextBg: (color) => {
      setTextBgCommand.run({ color });
      focusView();
    },
    onRestoreColors: () => {
      resetInlineColorsCommand.run();
      focusView();
    },
    onClearFormat: () => {
      clearInlineFormattingCommand.run();
      focusView();
    },
  };
}
