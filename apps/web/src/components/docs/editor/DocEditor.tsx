/** 文档编辑器主组件（M68-02）：标题 + 所见即所得/源码双模式 + 查找替换 + 400ms 防抖自动保存 + 快捷键作用域。 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DOC_LIMITS, uuidv7 } from '@note/core';
import type { LocalDoc } from '@note/sync';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import { DocsAutoSaver } from '../../../domain/docs/autosave.ts';
import { extractAttachmentIds } from '../../../domain/docs/assets.ts';
import { analyzeWysiwygSupport } from '../../../domain/docs/editorSupport.ts';
import { titleHasMatch } from '../../../domain/docs/findReplace.ts';
import { updateDoc } from '../../../domain/docs/localActions.ts';
import { EMPTY_TOOLBAR_STATE, type ToolbarState } from '../../../domain/docs/toolbar.ts';
import { linkAttachmentsToDoc } from '../../../domain/transfer/attachment-registry.ts';
import type { WebNoteStore } from '../../../store/web-store.ts';
import { EditorImageStatus } from './EditorImageStatus.tsx';
import { EditorToolbar } from './EditorToolbar.tsx';
import { FindBar } from './FindBar.tsx';
import { LinkDialog } from './LinkDialog.tsx';
import { SourceEditor, type SourceEditorHandle } from './SourceEditor.tsx';
import { useDocImages } from './useDocImages.ts';
import { useEditorKeydown } from './useEditorKeydown.ts';
import { WysiwygEditor, type WysiwygHandle } from './WysiwygEditor.tsx';

interface Props {
  store: WebNoteStore;
  doc: LocalDoc;
  onExit: () => void;
  onRefresh?: () => void;
  focusMode: boolean;
  onToggleFocus: () => void;
  typewriter: boolean;
  paragraphFocus: boolean;
  onToggleTypewriter: () => void;
  onToggleParagraphFocus: () => void;
}

type EditorMode = 'wysiwyg' | 'source';

interface Draft {
  title: string;
  content: string;
}

function sameDraft(a: Draft, b: Draft): boolean {
  return a.title === b.title && a.content === b.content;
}

export function DocEditor({
  store,
  doc,
  onExit,
  onRefresh,
  focusMode,
  onToggleFocus,
  typewriter,
  paragraphFocus,
  onToggleTypewriter,
  onToggleParagraphFocus,
}: Props) {
  const initialSupport = useMemo(() => analyzeWysiwygSupport(doc.content), [doc.id]);
  const [title, setTitle] = useState(doc.title);
  const [mode, setMode] = useState<EditorMode>(initialSupport.supported ? 'wysiwyg' : 'source');
  const [fallbackHint, setFallbackHint] = useState(!initialSupport.supported);
  const titleRef = useRef(doc.title);
  const contentRef = useRef(doc.content);
  const refreshRef = useRef(onRefresh);
  refreshRef.current = onRefresh;
  const exitRef = useRef(onExit);
  exitRef.current = onExit;

  const saver = useRef<DocsAutoSaver<Draft> | null>(null);
  if (saver.current === null) {
    saver.current = new DocsAutoSaver<Draft>(
      (draft) => {
        try {
          const attachmentIds = extractAttachmentIds(draft.content);
          updateDoc(store, doc.id, { title: draft.title, content: draft.content, attachmentIds }, { newId: uuidv7 });
          linkAttachmentsToDoc(attachmentIds, doc.id);
          refreshRef.current?.();
        } catch {
          // 超限等写入失败保持编辑态，不打断输入
        }
      },
      sameDraft,
      { title: doc.title, content: doc.content },
    );
  }

  const wyRef = useRef<WysiwygHandle>(null);
  const srcRef = useRef<SourceEditorHandle>(null);

  const insertMarkdown = useCallback((markdown: string) => {
    if (mode === 'wysiwyg') wyRef.current?.insertMarkdown(markdown);
    else srcRef.current?.insertMarkdown(markdown);
  }, [mode]);
  const images = useDocImages({ contentRef, mode, insertMarkdown });

  const [findOpen, setFindOpen] = useState(false);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [total, setTotal] = useState(0);
  const [index, setIndex] = useState(-1);
  const [findMsg, setFindMsg] = useState('');
  const [linkOpen, setLinkOpen] = useState(false);
  const [slashOpen, setSlashOpen] = useState(false);
  const [bodyEmpty, setBodyEmpty] = useState(() => doc.content.trim().length === 0);
  const [toolbarState, setToolbarState] = useState<ToolbarState>(EMPTY_TOOLBAR_STATE);
  const titleElRef = useRef<HTMLTextAreaElement>(null);

  // 标题输入框随内容换行增高：长标题（如书名）编辑时完整可见，不横向截断
  useLayoutEffect(() => {
    const el = titleElRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [title]);

  const schedule = useCallback((nextTitle: string, nextContent: string) => {
    saver.current?.schedule({ title: nextTitle, content: nextContent });
  }, []);

  const finish = useCallback(() => {
    saver.current?.flush();
    exitRef.current();
  }, []);

  const onTitleChange = (value: string) => {
    titleRef.current = value;
    setTitle(value);
    schedule(value, contentRef.current);
  };

  const onContentChange = (markdown: string) => {
    if (markdown === contentRef.current) return;
    contentRef.current = markdown;
    setBodyEmpty(markdown.trim().length === 0);
    schedule(titleRef.current, markdown);
  };

  const switchMode = (next: EditorMode) => {
    if (next === mode) return;
    setFindOpen(false);
    if (next === 'wysiwyg') {
      const support = analyzeWysiwygSupport(contentRef.current);
      if (!support.supported) {
        setFallbackHint(true);
        return;
      }
      setFallbackHint(false);
    }
    setMode(next);
  };

  const openFind = useCallback((withReplace: boolean) => {
    if (mode === 'source') {
      srcRef.current?.openFind();
      return;
    }
    setFindMsg('');
    setReplaceOpen(withReplace);
    setFindOpen(true);
  }, [mode]);

  const runSearch = useCallback((q: string) => {
    setFindMsg('');
    if (q.length === 0) {
      setTotal(0);
      setIndex(-1);
      return;
    }
    const res = wyRef.current?.search(q);
    setTotal(res?.total ?? 0);
    setIndex(res?.index ?? -1);
  }, []);

  const onQueryChange = (value: string) => {
    setQuery(value);
    runSearch(value);
  };

  const onNext = useCallback(() => {
    if (query.length === 0) return;
    const res = wyRef.current?.next(1);
    if (res) {
      setTotal(res.total);
      setIndex(res.index);
    }
  }, [query]);

  const onPrev = useCallback(() => {
    if (query.length === 0) return;
    const res = wyRef.current?.next(-1);
    if (res) {
      setTotal(res.total);
      setIndex(res.index);
    }
  }, [query]);

  const onReplaceOne = useCallback(() => {
    if (query.length === 0) return;
    const res = wyRef.current?.replaceCurrent(replacement);
    if (res) {
      setTotal(res.total);
      setIndex(res.index);
    }
  }, [query, replacement]);

  const onReplaceAll = useCallback(() => {
    if (query.length === 0) return;
    const n = wyRef.current?.replaceAll(replacement) ?? 0;
    setTotal(0);
    setIndex(-1);
    setFindMsg(DOCS_COPY.docsFindReplaced(n));
  }, [query, replacement]);

  useEditorKeydown({
    mode,
    overlayOpen: findOpen || linkOpen || slashOpen,
    findOpen,
    linkOpen,
    focusMode,
    closeFind: () => setFindOpen(false),
    finish,
    openFind,
    openLink: () => setLinkOpen(true),
    format: (intent) => wyRef.current?.format(intent),
    toggleFocus: onToggleFocus,
    toggleTypewriter: onToggleTypewriter,
    toggleParagraphFocus: onToggleParagraphFocus,
  });

  // 失焦/切后台/卸载立即 flush
  useEffect(() => {
    const flush = () => {
      saver.current?.flush();
    };
    const onVisible = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisible);
      flush();
    };
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      if (mode === 'wysiwyg') wyRef.current?.focus();
      else srcRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [mode]);

  const displayTitle = title.trim().length > 0 ? title.trim() : DOCS_COPY.docsUnnamed;

  return (
    <div
      className="docs-editor"
      data-docs-editor
      data-mode={mode}
      data-typewriter={typewriter ? 'true' : 'false'}
      data-paragraph-focus={paragraphFocus ? 'true' : 'false'}
      onPasteCapture={(e) => images.handlePaste(e.nativeEvent)}
      onDropCapture={(e) => images.handleDrop(e.nativeEvent)}
    >
      <EditorToolbar
        mode={mode}
        state={mode === 'wysiwyg' ? toolbarState : EMPTY_TOOLBAR_STATE}
        onSwitchMode={switchMode}
        onFormat={(intent) => wyRef.current?.format(intent)}
        onBlock={(kind) => wyRef.current?.block(kind)}
        onCommand={(kind) => wyRef.current?.command(kind)}
        onOpenLink={() => setLinkOpen(true)}
        onFind={() => openFind(false)}
        onFinish={finish}
        onOpenPicker={images.openPicker}
        inputRef={images.inputRef}
        onPickFiles={images.pickFiles}
      />
      <textarea
        ref={titleElRef}
        className="docs-editor-title"
        rows={1}
        aria-label={DOCS_COPY.docsEditTitleLabel}
        placeholder={DOCS_COPY.docsTitlePlaceholder}
        maxLength={DOC_LIMITS.docTitle}
        value={title}
        onChange={(e) => onTitleChange(e.target.value.replace(/\r?\n/g, ' '))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.preventDefault();
        }}
        onBlur={() => saver.current?.flush()}
      />
      {fallbackHint ? (
        <p className="docs-editor-hint docs-editor-fallback" role="status">
          {DOCS_COPY.docsSourceFallbackHint}
        </p>
      ) : null}
      <EditorImageStatus
        processing={images.processing}
        notice={images.notice}
        failures={images.failures}
        onRetry={images.retry}
      />
      {findOpen && mode === 'wysiwyg' ? (
        <FindBar
          replaceOpen={replaceOpen}
          query={query}
          replacement={replacement}
          total={total}
          index={index}
          titleHit={query.length > 0 && titleHasMatch(titleRef.current, query)}
          message={findMsg}
          onChangeQuery={onQueryChange}
          onChangeReplacement={setReplacement}
          onPrev={onPrev}
          onNext={onNext}
          onReplaceOne={onReplaceOne}
          onReplaceAll={onReplaceAll}
          onClose={() => setFindOpen(false)}
          onToggleReplace={() => setReplaceOpen((v) => !v)}
        />
      ) : null}
      {linkOpen ? (
        <LinkDialog
          onApply={(href) => {
            wyRef.current?.setLink(href);
            setLinkOpen(false);
          }}
          onRemove={() => {
            wyRef.current?.removeLink();
            setLinkOpen(false);
          }}
          onClose={() => setLinkOpen(false)}
        />
      ) : null}
      <div className="docs-editor-body">
        {mode === 'wysiwyg' && bodyEmpty ? (
          <p className="docs-editor-placeholder" aria-hidden="true">
            {DOCS_COPY.docsEditorPlaceholder}
          </p>
        ) : null}
        {mode === 'wysiwyg' ? (
          <WysiwygEditor
            key="wysiwyg"
            ref={wyRef}
            initial={contentRef.current}
            ariaLabel={displayTitle}
            onChange={onContentChange}
            onBlur={() => saver.current?.flush()}
            onRequestLink={() => setLinkOpen(true)}
            onOverlayChange={setSlashOpen}
            onToolbarState={setToolbarState}
            hideSelectionBar={findOpen}
            typewriter={typewriter}
            paragraphFocus={paragraphFocus}
          />
        ) : (
          <SourceEditor
            key="source"
            ref={srcRef}
            initial={contentRef.current}
            ariaLabel={displayTitle}
            onChange={onContentChange}
            onBlur={() => saver.current?.flush()}
            typewriter={typewriter}
          />
        )}
      </div>
    </div>
  );
}
