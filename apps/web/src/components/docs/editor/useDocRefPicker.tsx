/** 引用选择器控制器（M88-04）：由 DocEditor 持有状态，选择后把生成的 Markdown 插入编辑器并归还焦点。 */
import { useState, type ReactNode } from 'react';
import type { RefPickerKind } from '../../../domain/docs/refPicker.ts';
import { DocRefPicker } from './DocRefPicker.tsx';
import type { EditorRefLinks } from './refLinks.ts';

export interface DocRefPickerController {
  open: (kind: RefPickerKind) => void;
  close: (returnFocus?: boolean) => void;
  isOpen: boolean;
  node: ReactNode;
}

export function useDocRefPicker(
  refLinks: EditorRefLinks,
  insert: (markdown: string) => void,
  refocus: () => void,
): DocRefPickerController {
  const [kind, setKind] = useState<RefPickerKind | null>(null);
  const open = (next: RefPickerKind) => setKind(next);
  const close = (returnFocus = true) => {
    setKind(null);
    if (returnFocus) refocus();
  };
  const pick = (markdown: string) => {
    setKind(null);
    insert(markdown);
  };
  const node: ReactNode =
    kind === null ? null : (
      <DocRefPicker
        kind={kind}
        notes={refLinks.notes}
        docs={refLinks.docs}
        onPick={pick}
        onClose={close}
      />
    );
  return { open, close, isOpen: kind !== null, node };
}
