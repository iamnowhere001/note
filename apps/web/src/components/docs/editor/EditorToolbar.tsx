/** 文档编辑器工具栏（M68-03 拆出）：模式切换 / 行内格式 / 链接 / 插图 / 查找 / 完成。 */
import type { RefObject } from 'react';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import type { InlineFormat } from './WysiwygEditor.tsx';

interface Props {
  mode: 'wysiwyg' | 'source';
  onSwitchMode: (mode: 'wysiwyg' | 'source') => void;
  onFormat: (intent: InlineFormat) => void;
  onOpenLink: () => void;
  onFind: () => void;
  onFinish: () => void;
  onOpenPicker: () => void;
  inputRef: RefObject<HTMLInputElement | null>;
  onPickFiles: (list: FileList | null) => void;
}

export function EditorToolbar(props: Props) {
  const { mode } = props;
  return (
    <div className="docs-editor-toolbar" role="toolbar" aria-label={DOCS_COPY.docsEditorToolbarLabel}>
      <button
        type="button"
        className={`docs-tool-btn${mode === 'wysiwyg' ? ' is-active' : ''}`}
        aria-pressed={mode === 'wysiwyg'}
        onClick={() => props.onSwitchMode('wysiwyg')}
      >
        {DOCS_COPY.docsWysiwygMode}
      </button>
      <button
        type="button"
        className={`docs-tool-btn${mode === 'source' ? ' is-active' : ''}`}
        aria-pressed={mode === 'source'}
        aria-label={DOCS_COPY.docsSourceMode}
        onClick={() => props.onSwitchMode('source')}
      >
        {DOCS_COPY.docsSourceMode}
      </button>
      {mode === 'wysiwyg' ? (
        <>
          <span className="docs-tool-sep" aria-hidden="true" />
          <button type="button" className="docs-tool-btn" aria-label={DOCS_COPY.docsBold} onClick={() => props.onFormat('bold')}>
            B
          </button>
          <button type="button" className="docs-tool-btn" aria-label={DOCS_COPY.docsItalic} onClick={() => props.onFormat('italic')}>
            I
          </button>
          <button type="button" className="docs-tool-btn" aria-label={DOCS_COPY.docsInlineCode} onClick={() => props.onFormat('inline-code')}>
            {'</>'}
          </button>
          <button type="button" className="docs-tool-btn" aria-label={DOCS_COPY.docsInsertLink} onClick={props.onOpenLink}>
            {DOCS_COPY.docsInsertLink}
          </button>
        </>
      ) : null}
      <span className="docs-tool-sep" aria-hidden="true" />
      <button type="button" className="docs-tool-btn" aria-label={DOCS_COPY.docsInsertImage} onClick={props.onOpenPicker}>
        {DOCS_COPY.docsInsertImage}
      </button>
      <input
        ref={props.inputRef}
        className="docs-file-input"
        type="file"
        accept="image/*"
        multiple
        hidden
        aria-label={DOCS_COPY.docsInsertImage}
        onChange={(e) => {
          props.onPickFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <button type="button" className="docs-tool-btn" onClick={props.onFind}>
        {DOCS_COPY.docsFindPlaceholder}
      </button>
      <span className="docs-tool-spacer" />
      <button type="button" className="docs-tool-btn" onClick={props.onFinish}>
        {DOCS_COPY.docsFinishEdit}
      </button>
    </div>
  );
}
