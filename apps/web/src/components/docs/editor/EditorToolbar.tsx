/** 文档编辑器工具栏（M68-03 / P0-5 / M71-03 图标化重排）：撤销重做 / 段落样式 / 行内 / 列表与块 / 缩进 / 插入 / 查找 / 模式与完成。 */
import type { MouseEvent, ReactNode, RefObject } from 'react';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import type { InlineFormat, ToolbarBlock, ToolbarState } from '../../../domain/docs/toolbar.ts';
import type { BlockCommandKind } from './blockCommands.ts';
import type { EditorCommandKind } from './editorCommands.ts';
import {
  IconBold,
  IconBulletList,
  IconCodeBlock,
  IconFind,
  IconImage,
  IconIndent,
  IconInlineCode,
  IconItalic,
  IconLink,
  IconMinus,
  IconOrderedList,
  IconOutdent,
  IconQuote,
  IconRedo,
  IconSource,
  IconStrike,
  IconTable,
  IconTaskList,
  IconUndo,
  IconWysiwyg,
} from './EditorIcons.tsx';

interface Props {
  mode: 'wysiwyg' | 'source';
  state: ToolbarState;
  onSwitchMode: (mode: 'wysiwyg' | 'source') => void;
  onFormat: (intent: InlineFormat) => void;
  onBlock: (kind: BlockCommandKind) => void;
  onCommand: (kind: EditorCommandKind) => void;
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
  { value: 'h4', label: DOCS_COPY.docsSlashHeading4 },
  { value: 'h5', label: DOCS_COPY.docsSlashHeading5 },
  { value: 'bullet', label: DOCS_COPY.docsSlashBulletList },
  { value: 'ordered', label: DOCS_COPY.docsSlashOrderedList },
  { value: 'task', label: DOCS_COPY.docsTaskList },
  { value: 'quote', label: DOCS_COPY.docsSlashQuote },
  { value: 'code', label: DOCS_COPY.docsSlashCodeBlock },
];

/** 按钮上按下鼠标不抢编辑器焦点，选区与光标留在正文里 */
const keepSelection = (e: MouseEvent<HTMLButtonElement>) => e.preventDefault();

function ToolGroup({ children }: { children: ReactNode }) {
  return <div className="docs-tool-group">{children}</div>;
}

export function EditorToolbar(props: Props) {
  const { mode, state } = props;
  const on = mode === 'wysiwyg';
  const blockActive = (block: string): boolean => on && state.block === block;
  const fileInput = (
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
  );
  return (
    <div className="docs-editor-toolbar" role="toolbar" aria-label={DOCS_COPY.docsEditorToolbarLabel}>
      {on ? (
        <>
          <ToolGroup>
            <button
              type="button"
              className="docs-tool-btn docs-tool-icon"
              aria-label={DOCS_COPY.docsUndoEdit}
              title={DOCS_COPY.docsUndoEdit}
              disabled={!state.canUndo}
              onMouseDown={keepSelection}
              onClick={() => props.onCommand('undo')}
            >
              <IconUndo />
            </button>
            <button
              type="button"
              className="docs-tool-btn docs-tool-icon"
              aria-label={DOCS_COPY.docsRedoEdit}
              title={DOCS_COPY.docsRedoEdit}
              disabled={!state.canRedo}
              onMouseDown={keepSelection}
              onClick={() => props.onCommand('redo')}
            >
              <IconRedo />
            </button>
          </ToolGroup>
          <span className="docs-tool-sep" aria-hidden="true" />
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
          <ToolGroup>
            <button
              type="button"
              className={`docs-tool-btn docs-tool-icon${on && state.bold ? ' is-active' : ''}`}
              aria-label={DOCS_COPY.docsBold}
              aria-pressed={on && state.bold}
              title={DOCS_COPY.docsBold}
              onMouseDown={keepSelection}
              onClick={() => props.onFormat('bold')}
            >
              <IconBold />
            </button>
            <button
              type="button"
              className={`docs-tool-btn docs-tool-icon${on && state.italic ? ' is-active' : ''}`}
              aria-label={DOCS_COPY.docsItalic}
              aria-pressed={on && state.italic}
              title={DOCS_COPY.docsItalic}
              onMouseDown={keepSelection}
              onClick={() => props.onFormat('italic')}
            >
              <IconItalic />
            </button>
            <button
              type="button"
              className={`docs-tool-btn docs-tool-icon${on && state.strike ? ' is-active' : ''}`}
              aria-label={DOCS_COPY.docsStrike}
              aria-pressed={on && state.strike}
              title={DOCS_COPY.docsStrike}
              onMouseDown={keepSelection}
              onClick={() => props.onCommand('strike')}
            >
              <IconStrike />
            </button>
            <button
              type="button"
              className={`docs-tool-btn docs-tool-icon${on && state.inlineCode ? ' is-active' : ''}`}
              aria-label={DOCS_COPY.docsInlineCode}
              aria-pressed={on && state.inlineCode}
              title={DOCS_COPY.docsInlineCode}
              onMouseDown={keepSelection}
              onClick={() => props.onFormat('inline-code')}
            >
              <IconInlineCode />
            </button>
          </ToolGroup>
          <span className="docs-tool-sep" aria-hidden="true" />
          <ToolGroup>
            {(
              [
                ['bullet', DOCS_COPY.docsSlashBulletList, <IconBulletList key="i" />],
                ['ordered', DOCS_COPY.docsSlashOrderedList, <IconOrderedList key="i" />],
                ['task', DOCS_COPY.docsTaskList, <IconTaskList key="i" />],
                ['quote', DOCS_COPY.docsSlashQuote, <IconQuote key="i" />],
                ['code', DOCS_COPY.docsSlashCodeBlock, <IconCodeBlock key="i" />],
                ['hr', DOCS_COPY.docsSlashHr, <IconMinus key="i" />],
              ] as const
            ).map(([kind, label, icon]) => (
              <button
                key={kind}
                type="button"
                className={`docs-tool-btn docs-tool-icon${blockActive(kind) ? ' is-active' : ''}`}
                aria-label={label}
                aria-pressed={blockActive(kind)}
                title={label}
                onMouseDown={keepSelection}
                onClick={() => props.onBlock(kind)}
              >
                {icon}
              </button>
            ))}
          </ToolGroup>
          <span className="docs-tool-sep" aria-hidden="true" />
          <ToolGroup>
            <button
              type="button"
              className="docs-tool-btn docs-tool-icon"
              aria-label={DOCS_COPY.docsOutdent}
              title={DOCS_COPY.docsOutdent}
              onMouseDown={keepSelection}
              onClick={() => props.onCommand('outdent')}
            >
              <IconOutdent />
            </button>
            <button
              type="button"
              className="docs-tool-btn docs-tool-icon"
              aria-label={DOCS_COPY.docsIndent}
              title={DOCS_COPY.docsIndent}
              onMouseDown={keepSelection}
              onClick={() => props.onCommand('indent')}
            >
              <IconIndent />
            </button>
          </ToolGroup>
          <span className="docs-tool-sep" aria-hidden="true" />
          <ToolGroup>
            <button
              type="button"
              className="docs-tool-btn docs-tool-icon"
              aria-label={DOCS_COPY.docsInsertLink}
              title={DOCS_COPY.docsInsertLink}
              onMouseDown={keepSelection}
              onClick={props.onOpenLink}
            >
              <IconLink />
            </button>
            <button
              type="button"
              className="docs-tool-btn docs-tool-icon"
              aria-label={DOCS_COPY.docsInsertImage}
              title={DOCS_COPY.docsInsertImage}
              onMouseDown={keepSelection}
              onClick={props.onOpenPicker}
            >
              <IconImage />
            </button>
            <button
              type="button"
              className="docs-tool-btn docs-tool-icon"
              aria-label={DOCS_COPY.docsInsertTable}
              title={DOCS_COPY.docsInsertTable}
              onMouseDown={keepSelection}
              onClick={() => props.onCommand('table')}
            >
              <IconTable />
            </button>
            <button
              type="button"
              className="docs-tool-btn docs-tool-icon"
              aria-label={DOCS_COPY.docsFindPlaceholder}
              title={DOCS_COPY.docsFindPlaceholder}
              onMouseDown={keepSelection}
              onClick={props.onFind}
            >
              <IconFind />
            </button>
          </ToolGroup>
        </>
      ) : (
        <ToolGroup>
          <button
            type="button"
            className="docs-tool-btn docs-tool-icon"
            aria-label={DOCS_COPY.docsInsertImage}
            title={DOCS_COPY.docsInsertImage}
            onClick={props.onOpenPicker}
          >
            <IconImage />
          </button>
          <button
            type="button"
            className="docs-tool-btn docs-tool-icon"
            aria-label={DOCS_COPY.docsFindPlaceholder}
            title={DOCS_COPY.docsFindPlaceholder}
            onClick={props.onFind}
          >
            <IconFind />
          </button>
        </ToolGroup>
      )}
      {fileInput}
      <div className="docs-tool-end">
        <span className="docs-tool-modes">
          <button
            type="button"
            className={`docs-tool-btn docs-tool-icon docs-tool-mode${mode === 'wysiwyg' ? ' is-active' : ''}`}
            aria-label={DOCS_COPY.docsWysiwygMode}
            aria-pressed={mode === 'wysiwyg'}
            title={DOCS_COPY.docsWysiwygMode}
            onClick={() => props.onSwitchMode('wysiwyg')}
          >
            <IconWysiwyg />
          </button>
          <button
            type="button"
            className={`docs-tool-btn docs-tool-icon docs-tool-mode${mode === 'source' ? ' is-active' : ''}`}
            aria-label={DOCS_COPY.docsSourceMode}
            aria-pressed={mode === 'source'}
            title={DOCS_COPY.docsSourceMode}
            onClick={() => props.onSwitchMode('source')}
          >
            <IconSource />
          </button>
        </span>
        <button type="button" className="docs-tool-btn docs-tool-finish" onClick={props.onFinish}>
          {DOCS_COPY.docsFinishEdit}
        </button>
      </div>
    </div>
  );
}