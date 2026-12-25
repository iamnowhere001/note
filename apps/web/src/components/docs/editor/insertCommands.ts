/** 插入命令复用（M88-03）：斜杠菜单与块首「+」插入菜单共用同一套块命令映射。 */
import type { SlashKind } from '../../../design/docsSlashItems.ts';
import type { RefPickerKind } from '../../../domain/docs/refPicker.ts';
import { runBlockCommand } from './blockCommands.ts';
import { runEditorCommand } from './editorCommands.ts';

export function isPickerKind(kind: SlashKind): kind is RefPickerKind {
  return kind === 'note-ref' || kind === 'note-embed' || kind === 'doc-link';
}

export interface SlashKindHooks {
  requestImage?: () => void;
  requestPicker?: (kind: RefPickerKind) => void;
}

export function applySlashKind(kind: SlashKind, hooks: SlashKindHooks = {}): void {
  if (kind === 'image') {
    hooks.requestImage?.();
    return;
  }
  if (isPickerKind(kind)) {
    hooks.requestPicker?.(kind);
    return;
  }
  if (kind === 'table') {
    runEditorCommand('table');
    return;
  }
  runBlockCommand(kind);
}
