/** 隐藏的图片选择输入（M88-02）：从已撤掉的常驻工具条抽离，由斜杠菜单「图片」与粘贴/拖拽入口触发。 */
import type { RefObject } from 'react';
import { DOCS_COPY } from '../../../design/docsCopy.ts';

interface Props {
  inputRef: RefObject<HTMLInputElement | null>;
  onPickFiles: (list: FileList | null) => void;
}

export function EditorImageInput({ inputRef, onPickFiles }: Props) {
  return (
    <input
      ref={inputRef}
      className="docs-file-input"
      type="file"
      accept="image/*"
      multiple
      hidden
      aria-label={DOCS_COPY.docsInsertImage}
      onChange={(e) => {
        onPickFiles(e.target.files);
        e.target.value = '';
      }}
    />
  );
}
