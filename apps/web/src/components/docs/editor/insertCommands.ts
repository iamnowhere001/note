/** 插入命令复用（M88-03）：斜杠菜单与块首「+」插入菜单共用同一套块命令映射。 */
import type { SlashKind } from '../../../design/docsSlashItems.ts';
import { runBlockCommand } from './blockCommands.ts';
import { runEditorCommand } from './editorCommands.ts';

export function applySlashKind(kind: SlashKind, requestImage?: () => void): void {
  if (kind === 'image') {
    requestImage?.();
    return;
  }
  if (kind === 'table') {
    runEditorCommand('table');
    return;
  }
  runBlockCommand(kind);
}
