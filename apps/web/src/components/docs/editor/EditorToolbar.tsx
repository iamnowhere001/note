/** 文档编辑器工具栏（M68-03 拆出 / 优化方案 P0-5 扩容）：段落样式 / 行内 / 块 / 插入 / 查找 / 模式与完成，含激活态。 */
import type { RefObject } from 'react';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import type { ToolbarBlock, ToolbarState } from '../../../domain/docs/toolbar.ts';
import type { BlockCommandKind } from './blockCommands.ts';
import type { InlineFormat } from './WysiwygEditor.tsx';

interface Props {
  mode: 'wysiwyg' | 'source';
  state: ToolbarState;
  onSwitchMode: (mode: 'wysiwyg' | 'source') => void;
  onFormat: (intent: InlineFormat) => void;
  onBlock: (kind: BlockCommandKind) => void;
  onOpenLink: () => void;
  onFind: () => void;
  onFinish: () => void;
  onOpenPicker: () => void;
  inputRef: RefObject<HTMLInputElement | null>;
  onPickFiles: (list: FileList | null) => void;
}

const STYLE_OPTIONS: readonly { value: ToolbarBlock; label: string }[] = [
  { value: 'paragraph', label: DOCS_COPY.docsToolbarParagraph },
  { value: 'h1', label: DOCS_COPY.docsSlashHeading1 },
  { value: 'h2', label: DOCS_COPY.docsSlashHeading2 },
  { value: 'h3', label: DOCS_COPY.docsSlashHeading3 },
  { value: 'bullet', label: DOCS_COPY.docsSlashBulletList },
  { value: 'ordered', label: DOCS_COPY.docsSlashOrderedList },
  { value: 'quote', label: DOCS_COPY.docsSlashQuote },
  { value: 'code', label: DOCS_COPY.docsSlashCodeBlock },
];

const BLOCK_BUTTONS: readonly { kind: BlockCommandKind; label: string; text: string }[] = [
  { kind: 'bullet', label: DOCS_COPY.docsSlashBulletList, text: '•' },
  { kind: 'ordered', label: DOCS_COPY.docsSlashOrderedList, text: '1.' },
  { kind: 'quote', label: DOCS_COPY.docsSlashQuote, text: '“”' },
  { kind: 'code', label: DOCS_COPY.docsSlashCodeBlock, text: '```' },
  { kind: 'hr', label: DOCS_COPY.docsSlashHr, text: '—' },
];

export function EditorToolbar(props: Props) {
  const { mode, state } = props;
  const on = mode === 'wysiwyg';
  const blockActive = (block: string): boolean => on && state.block === block;
  return (
    <div className="docs-editor-toolbar" role="toolbar" aria-label={DOCS_COPY.docsEditorToolbarLabel}>
      {on ? (
        <>
          <select
            className="docs-tool-select"
            aria-label={DOCS_COPY.docsToolbarStyleLabel}
            value={state.block}
            onChange={(e) => props.onBlock(e.target.value as BlockCommandKind)}
          >
            {STYLE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <span className="docs-tool-sep" aria-hidden="true" />
          <button
            type="button"
            className={`docs-tool-btn${on && state.bold ? ' is-active' : ''}`}
            aria-label={DOCS_COPY.docsBold}
            aria-pressed={on && state.bold}
            title={DOCS_COPY.docsBold}
            onClick={() => props.onFormat('bold')}
          >
            B
          </button>
          <button
            type="button"
            className={`docs-tool-btn${on && state.italic ? ' is-active' : ''}`}
            aria-label={DOCS_COPY.docsItalic}
            aria-pressed={on && state.italic}
            title={DOCS_COPY.docsItalic}
            onClick={() => props.onFormat('italic')}
          >
            I
          </button>
          <button
            type="button"
            className={`docs-tool-btn${on && state.inlineCode ? ' is-active' : ''}`}
            aria-label={DOCS_COPY.docsInlineCode}
            aria-pressed={on && state.inlineCode}
            title={DOCS_COPY.docsInlineCode}
            onClick={() => props.onFormat('inline-code')}
          >
            {'</>'}
          </button>
          <span className="docs-tool-sep" aria-hidden="true" />
          {BLOCK_BUTTONS.map((b) => (
            <button
              key={b.kind}
              type="button"
              className={`docs-tool-btn docs-tool-glyph${blockActive(b.kind) ? ' is-active' : ''}`}
              aria-label={b.label}
              aria-pressed={blockActive(b.kind)}
              title={b.label}
              onClick={() => props.onBlock(b.kind)}
            >
              {b.text}
            </button>
          ))}
          <span className="docs-tool-sep" aria-hidden="true" />
          <button type="button" className="docs-tool-btn" aria-label={DOCS_COPY.docsInsertLink} onClick={props.onOpenLink}>
            {DOCS_COPY.docsInsertLink}
          </button>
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
        </>
      ) : (
        <>
          <button
            type="button"
            className="docs-tool-btn"
            aria-label={DOCS_COPY.docsInsertImage}
            onClick={props.onOpenPicker}
          >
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
        </>
      )}
      <span className="docs-tool-spacer" />
      <span className="docs-tool-modes">
        <button
          type="button"
          className={`docs-tool-btn docs-tool-mode${mode === 'wysiwyg' ? ' is-active' : ''}`}
          aria-pressed={mode === 'wysiwyg'}
          onClick={() => props.onSwitchMode('wysiwyg')}
        >
          {DOCS_COPY.docsWysiwygMode}
        </button>
        <button
          type="button"
          className={`docs-tool-btn docs-tool-mode${mode === 'source' ? ' is-active' : ''}`}
          aria-pressed={mode === 'source'}
          aria-label={DOCS_COPY.docsSourceMode}
          title={DOCS_COPY.docsSourceMode}
          onClick={() => props.onSwitchMode('source')}
        >
          {DOCS_COPY.docsSourceMode}
        </button>
      </span>
      <button type="button" className="docs-tool-btn docs-tool-finish" onClick={props.onFinish}>
        {DOCS_COPY.docsFinishEdit}
      </button>
    </div>
  );
}