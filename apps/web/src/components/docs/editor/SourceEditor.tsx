/** CodeMirror 6 源码编辑器（M68-02 / ADR-0052）：与所见即所得共用同一 Markdown 事实源与自动保存通道。 */
import { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap, lineNumbers, highlightActiveLine, drawSelection } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { searchKeymap, search, openSearchPanel } from '@codemirror/search';
import { markdown } from '@codemirror/lang-markdown';
import { syntaxHighlighting, defaultHighlightStyle } from '@codemirror/language';
import { DOCS_COPY } from '../../../design/docsCopy.ts';

export interface SourceEditorHandle {
  focus(): void;
  getValue(): string;
  openFind(): void;
  insertMarkdown(text: string): void;
}

interface Props {
  initial: string;
  ariaLabel: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
}

export const SourceEditor = forwardRef<SourceEditorHandle, Props>(function SourceEditor(
  { initial, ariaLabel, onChange, onBlur },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const changeRef = useRef(onChange);
  const blurRef = useRef(onBlur);
  changeRef.current = onChange;
  blurRef.current = onBlur;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const state = EditorState.create({
      doc: initial,
      extensions: [
        lineNumbers(),
        drawSelection(),
        highlightActiveLine(),
        history(),
        search({ top: true }),
        markdown(),
        syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
        keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap]),
        EditorView.lineWrapping,
        EditorView.contentAttributes.of({ 'aria-label': ariaLabel, 'aria-multiline': 'true' }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) changeRef.current(update.state.doc.toString());
        }),
        EditorView.domEventHandlers({
          blur: () => {
            blurRef.current?.();
          },
        }),
      ],
    });
    const view = new EditorView({ state, parent: host });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // 仅在挂载时创建；initial 变化由父组件以 key 重挂载
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useImperativeHandle(ref, () => ({
    focus: () => viewRef.current?.focus(),
    getValue: () => viewRef.current?.state.doc.toString() ?? initial,
    insertMarkdown: (text) => {
      const view = viewRef.current;
      if (!view || text.length === 0) return;
      view.dispatch(view.state.replaceSelection(text));
      view.focus();
    },
    openFind: () => {
      const view = viewRef.current;
      if (!view) return;
      view.focus();
      openSearchPanel(view);
    },
  }));

  return (
    <div className="docs-source-editor" data-docs-source>
      <div className="docs-source-surface" ref={hostRef} />
      <p className="docs-editor-hint">{DOCS_COPY.docsSourceFindHint}</p>
    </div>
  );
});
