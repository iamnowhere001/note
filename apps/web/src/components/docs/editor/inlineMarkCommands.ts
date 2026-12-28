/** 行内格式命令（ADR-0057）：下划线、字体颜色、背景颜色、恢复默认与清除格式，以及 ⌘U。 */
import { $command } from '@milkdown/kit/utils';
import { toggleMark } from '@milkdown/kit/prose/commands';
import { Plugin, type Command, type EditorState, type Transaction } from '@milkdown/kit/prose/state';
import type { MarkType } from '@milkdown/kit/prose/model';
import { normalizeHexColor } from '../../../domain/docs/inlineMarks.ts';
import { textBgSchema, textColorSchema, underlineSchema } from './inlineMarkSchema.ts';

export interface ColorPayload {
  /** null 表示移除该颜色（恢复默认） */
  color: string | null;
}

export const toggleUnderlineCommand = $command('ToggleUnderline', (ctx) => () => toggleMark(underlineSchema.type(ctx)));

function removeMarkType(type: MarkType): Command {
  return (state: EditorState, dispatch?: (tr: Transaction) => void): boolean => {
    const { from, to, empty } = state.selection;
    if (empty) {
      const stored = (state.storedMarks ?? state.selection.$from.marks()).filter((m) => m.type !== type);
      if (dispatch) dispatch(state.tr.setStoredMarks(stored));
      return true;
    }
    if (dispatch) dispatch(state.tr.removeMark(from, to, type));
    return true;
  };
}

/** 设置 mark（已有同类型 mark 时替换而不是被 toggleMark 整体移除） */
function setMarkType(type: MarkType, attrs: Record<string, unknown>): Command {
  return (state: EditorState, dispatch?: (tr: Transaction) => void): boolean => {
    const { from, to, empty } = state.selection;
    if (empty) {
      const current = state.storedMarks ?? state.selection.$from.marks();
      const next = [...current.filter((m) => m.type !== type), type.create(attrs)];
      if (dispatch) dispatch(state.tr.setStoredMarks(next));
      return true;
    }
    if (dispatch) {
      dispatch(state.tr.removeMark(from, to, type).addMark(from, to, type.create(attrs)));
    }
    return true;
  };
}

function colorCommand(name: 'SetTextColor' | 'SetTextBg', schema: typeof textColorSchema | typeof textBgSchema) {
  return $command<ColorPayload, string>(name, (ctx) => (payload = { color: null }) => {
    const type = schema.type(ctx);
    const hex = payload.color ? normalizeHexColor(payload.color) : null;
    if (!hex) return removeMarkType(type);
    return setMarkType(type, { color: hex });
  });
}

export const setTextColorCommand = colorCommand('SetTextColor', textColorSchema);
export const setTextBgCommand = colorCommand('SetTextBg', textBgSchema);

/** 恢复默认：只移除字体颜色与背景颜色，保留加粗 / 斜体 / 删除线 / 下划线等其它格式 */
export const resetInlineColorsCommand = $command('ResetInlineColors', (ctx) => () => (state, dispatch) => {
  const textColor = textColorSchema.type(ctx);
  const textBg = textBgSchema.type(ctx);
  const { from, to, empty } = state.selection;
  if (empty) {
    const stored = (state.storedMarks ?? state.selection.$from.marks()).filter((m) => m.type !== textColor && m.type !== textBg);
    if (dispatch) dispatch(state.tr.setStoredMarks(stored));
    return true;
  }
  if (dispatch) {
    dispatch(state.tr.removeMark(from, to, textColor).removeMark(from, to, textBg));
  }
  return true;
});

/** 清除格式：移除选区全部行内标记（链接、颜色、强调、行内代码等） */
export const clearInlineFormattingCommand = $command('ClearInlineFormatting', () => () => (state, dispatch) => {
  const { from, to, empty } = state.selection;
  if (empty) return false;
  if (dispatch) dispatch(state.tr.removeMark(from, to));
  return true;
});

/** ⌘U / Ctrl+U 切换下划线（ProseMirror keymap 层处理，避免与浏览器「查看源代码」抢键） */
export function createUnderlineKeymapPlugin(): Plugin {
  return new Plugin({
    props: {
      handleKeyDown(view, event) {
        if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return false;
        if (event.key.toLowerCase() !== 'u') return false;
        const type = view.state.schema.marks.underline;
        if (!type) return false;
        event.preventDefault();
        return toggleMark(type)(view.state, view.dispatch, view);
      },
    },
  });
}