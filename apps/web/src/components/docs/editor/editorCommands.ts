/** 编辑态行内/列表/历史/插入命令（M71-03）：工具条按钮统一入口，不依赖组件状态。 */
import {
  liftListItemCommand,
  sinkListItemCommand,
  toggleEmphasisCommand,
  toggleInlineCodeCommand,
  toggleStrongCommand,
} from '@milkdown/kit/preset/commonmark';
import { insertTableCommand, toggleStrikethroughCommand } from '@milkdown/kit/preset/gfm';
import type { InlineFormat } from '../../../domain/docs/toolbar.ts';
import { redoCommand, undoCommand } from '@milkdown/kit/plugin/history';
import { toggleUnderlineCommand } from './inlineMarkCommands.ts';

export type EditorCommandKind = 'undo' | 'redo' | 'strike' | 'indent' | 'outdent' | 'table';

export function runEditorCommand(kind: EditorCommandKind): void {
  if (kind === 'undo') undoCommand.run();
  else if (kind === 'redo') redoCommand.run();
  else if (kind === 'strike') toggleStrikethroughCommand.run();
  else if (kind === 'indent') sinkListItemCommand.run();
  else if (kind === 'outdent') liftListItemCommand.run();
  else insertTableCommand.run({ row: 3, col: 3 });
}
export function applyInlineFormat(kind: InlineFormat): void {
  if (kind === 'bold') toggleStrongCommand.run();
  else if (kind === 'italic') toggleEmphasisCommand.run();
  else if (kind === 'strike') runEditorCommand('strike');
  else if (kind === 'underline') toggleUnderlineCommand.run();
  else toggleInlineCodeCommand.run();
}
