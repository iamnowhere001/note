/** 文档编辑器主组件（M68-02）：标题 + 所见即所得/源码双模式 + 查找替换 + 400ms 防抖自动保存 + 快捷键作用域。 */
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { DOC_LIMITS, uuidv7 } from '@note/core';
import type { LocalDoc } from '@note/sync';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import { DocsAutoSaver } from '../../../domain/docs/autosave.ts';
import { extractAttachmentIds } from '../../../domain/docs/assets.ts';
import { analyzeWysiwygSupport } from '../../../domain/docs/editorSupport.ts';
import { titleHasMatch } from '../../../domain/docs/findReplace.ts';
import { updateDoc } from '../../../domain/docs/localActions.ts';
import { linkAttachmentsToDoc } from '../../../domain/transfer/attachment-registry.ts';
import type { WebNoteStore } from '../../../store/web-store.ts';
import { EditorImageStatus } from './EditorImageStatus.tsx';
import { DocEditorPopovers } from './DocEditorPopovers.tsx';
import type { EditorRefLinks } from './refLinks.ts';
import { useDocRefPicker } from './useDocRefPicker.tsx';
import { DocTitleField } from './DocTitleField.tsx';
import { EditorImageInput } from './EditorImageInput.tsx';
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
  onModeChange?: (mode: EditorMode) => void;
  refLinks: EditorRefLinks;
}

export type EditorMode = 'wysiwyg' | 'source';

export interface DocEditorHandle {
  finish(): void;
  openFind(withReplace?: boolean): void;
  setMode(mode: EditorMode): void;
}

type Draft = { title: string; content: string };

function sameDraft(a: Draft, b: Draft): boolean { return a.title === b.title && a.content === b.content; }

export const DocEditor = forwardRef<DocEditorHandle, Props>(function DocEditor({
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
  onModeChange,
  refLinks,
}: Props, ref) {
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
      (draft): boolean => {
        try {
          const attachmentIds = extractAttachmentIds(draft.content);
          updateDoc(store, doc.id, { title: draft.title, content: draft.content, attachmentIds }, { newId: uuidv7 });
          linkAttachmentsToDoc(attachmentIds, doc.id);
          refreshRef.current?.();
          setSaveError('');
          return true;
        } catch {
          // 超限或本地写库失败：不清空编辑缓冲、不推进保存基线；把原因明确告诉用户，下次触发自动重试
          setSaveError(draft.content.length > DOC_LIMITS.docContent ? DOCS_COPY.docsContentTooLong : DOCS_COPY.docsSaveFailed);
          return false;
        }
      },
      sameDraft,
      { title: doc.title, content: doc.content },
    );
  }
  const wyRef = useRef<WysiwygHandle>(null);
  const srcRef = useRef<SourceEditorHandle>(null);
  const refPicker = useDocRefPicker(refLinks, (md) => wyRef.current?.insertMarkdown(md), () => wyRef.current?.focus());
  const insertMarkdown = useCallback((markdown: string) => {
    (mode === 'wysiwyg' ? wyRef.current : srcRef.current)?.insertMarkdown(markdown);
  }, [mode]);
  const insertPlainText = useCallback((text: string) => {
    if (mode === 'wysiwyg') wyRef.current?.insertPlainText(text); else srcRef.current?.insertMarkdown(text);
  }, [mode]);
  const inCodeBlock = useCallback(() => wyRef.current?.isInCodeBlock() ?? false, []);
  const images = useDocImages({ contentRef, mode, insertMarkdown, insertPlainText, inCodeBlock });
  const [findOpen, setFindOpen] = useState(false);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [total, setTotal] = useState(0);
  const [index, setIndex] = useState(-1);
  const [findMsg, setFindMsg] = useState('');
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkHref, setLinkHref] = useState('');
  const [slashOpen, setSlashOpen] = useState(false);
  const [bodyEmpty, setBodyEmpty] = useState(() => doc.content.trim().length === 0);
  const [contentLength, setContentLength] = useState(() => doc.content.length);
  const [saveError, setSaveError] = useState('');
  const [titleNotice, setTitleNotice] = useState('');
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
    if (titleNotice.length > 0) setTitleNotice('');
    schedule(value, contentRef.current);
  };
  const onContentChange = (markdown: string) => {
    if (markdown === contentRef.current) return;
    contentRef.current = markdown;
    setBodyEmpty(markdown.trim().length === 0);
    setContentLength(markdown.length);
    schedule(titleRef.current, markdown);
  };  const switchMode = useCallback((next: EditorMode) => {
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
  }, [mode]);

  const openFind = useCallback((withReplace: boolean) => {
    if (mode === 'source') {
      srcRef.current?.openFind();
      return;
    }
    setLinkOpen(false);
    setFindMsg('');
    setReplaceOpen(withReplace);
    setFindOpen(true);
  }, [mode]);

  useEffect(() => {
    onModeChange?.(mode);
  }, [mode, onModeChange]);

  useImperativeHandle(ref, () => ({ finish, openFind, setMode: switchMode }), [finish, openFind, switchMode]);

  const closeFind = useCallback(() => {
    setFindOpen(false);
    if (mode === 'wysiwyg') wyRef.current?.focus();
    else srcRef.current?.focus();
  }, [mode]);

  const openLink = useCallback(() => {
    setFindOpen(false);
    setLinkHref(mode === 'wysiwyg' ? wyRef.current?.getActiveLink() ?? '' : '');
    setLinkOpen(true);
  }, [mode]);

  const closeLink = useCallback((refocus = true) => {
    setLinkOpen(false);
    if (refocus) wyRef.current?.focus();
  }, []);

  const applyLink = useCallback((href: string) => {
    wyRef.current?.setLink(href);
    closeLink();
  }, [closeLink]);

  const removeLink = useCallback(() => {
    wyRef.current?.removeLink();
    closeLink();
  }, [closeLink]);

  const onFindUpdate = useCallback((res: { total: number; index: number }) => {
    setTotal(res.total);
    setIndex(res.index);
  }, []);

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
    overlayOpen: findOpen || linkOpen || slashOpen || refPicker.isOpen,
    findOpen,
    linkOpen,
    slashOpen,
    pickerOpen: refPicker.isOpen,
    closePicker: () => refPicker.close(true),
    focusMode,
    closeFind,
    closeLink,
    closeSlash: () => wyRef.current?.closeSlash(),
    finish,
    openFind,
    openLink,
    format: (intent) => wyRef.current?.format(intent),
    toggleFocus: onToggleFocus,
    toggleTypewriter: onToggleTypewriter,
    toggleParagraphFocus: onToggleParagraphFocus,
  });

  // 重新打开查找条时按现有查询恢复命中与选中项
  useEffect(() => {
    if (!findOpen || mode !== 'wysiwyg') return;
    if (query.length > 0) runSearch(query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [findOpen, mode]);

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
      <EditorImageInput inputRef={images.inputRef} onPickFiles={images.pickFiles} />
      <DocTitleField
        title={title}
        notice={titleNotice}
        fallbackHint={fallbackHint}
        saveError={saveError}
        contentLength={contentLength}
        onChange={onTitleChange}
        onNotice={setTitleNotice}
        onEnter={() => {
          if (mode === 'wysiwyg') wyRef.current?.focusStart();
          else srcRef.current?.focus();
        }}
        onBlur={() => saver.current?.flush()}
      />
      <EditorImageStatus
        processing={images.processing}
        notice={images.notice}
        failures={images.failures}
        onRetry={images.retry}
      />
      <DocEditorPopovers
        find={
          findOpen && mode === 'wysiwyg'
            ? {
                replaceOpen, query, replacement, total, index,
                titleHit: query.length > 0 && titleHasMatch(titleRef.current, query),
                message: findMsg,
                onChangeQuery: onQueryChange,
                onChangeReplacement: setReplacement,
                onPrev, onNext, onReplaceOne, onReplaceAll, onClose: closeFind,
                onToggleReplace: () => setReplaceOpen((v) => !v),
              }
            : null
        }
        link={linkOpen ? { initialHref: linkHref, onApply: applyLink, onRemove: removeLink, onClose: closeLink } : null}
      />
      {refPicker.node}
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
            onRequestLink={openLink}
            onRequestImage={images.openPicker}
            onRequestPicker={refPicker.open}
            refLinks={refLinks}
            onOverlayChange={setSlashOpen}
            hideSelectionBar={findOpen}
            findActive={findOpen}
            onFindUpdate={onFindUpdate}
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
});
