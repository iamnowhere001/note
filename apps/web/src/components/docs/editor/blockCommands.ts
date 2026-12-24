/** 编辑态块级命令（P0-5 / M71-03）：常驻工具条与斜杠菜单共用；paragraph 走 wrapInHeading(0) 回到正文。 */
import {
  createCodeBlockCommand,
  insertHrCommand,
  wrapInBlockquoteCommand,
  wrapInBulletListCommand,
  wrapInHeadingCommand,
  wrapInOrderedListCommand,
} from '@milkdown/kit/preset/commonmark';
import { toggleTaskListCommand } from '@milkdown/kit/preset/gfm';

export type BlockCommandKind =
  | 'paragraph'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'h4'
  | 'h5'
  | 'bullet'
  | 'ordered'
  | 'task'
  | 'quote'
  | 'code'
  | 'hr';

export function runBlockCommand(kind: BlockCommandKind): void {
  if (kind === 'paragraph') wrapInHeadingCommand.run(0);
  else if (kind === 'h1') wrapInHeadingCommand.run(1);
  else if (kind === 'h2') wrapInHeadingCommand.run(2);
  else if (kind === 'h3') wrapInHeadingCommand.run(3);
  else if (kind === 'h4') wrapInHeadingCommand.run(4);
  else if (kind === 'h5') wrapInHeadingCommand.run(5);
  else if (kind === 'bullet') wrapInBulletListCommand.run();
  else if (kind === 'ordered') wrapInOrderedListCommand.run();
  else if (kind === 'task') toggleTaskListCommand.run();
  else if (kind === 'quote') wrapInBlockquoteCommand.run();
  else if (kind === 'code') createCodeBlockCommand.run();
  else insertHrCommand.run();
}