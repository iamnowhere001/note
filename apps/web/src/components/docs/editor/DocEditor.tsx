/** 文档编辑器主组件（M68-02）：标题 + 所见即所得/源码双模式 + 查找替换 + 400ms 防抖自动保存 + 快捷键作用域。 */
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { DOC_LIMITS, type DocIcon, uuidv7 } from '@note/core';
import type { LocalDoc } from '@note/sync';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import { DOC_DIGEST_INSERT_COPY } from '../../../design/docAiCopy.ts';
import { DocsAutoSaver } from '../../../domain/docs/autosave.ts';
import { extractAttachmentIds } from '../../../domain/docs/assets.ts';
import { analyzeWysiwygSupport } from '../../../domain/docs/editorSupport.ts';
import { titleHasMatch } from '../../../domain/docs/findReplace.ts';
import type { OutlineEntry } from '../../../domain/docs/outline.ts';
import { updateDoc } from '../../../domain/docs/localActions.ts';
import { linkAttachmentsToDoc } from '../../../domain/transfer/attachment-registry.ts';
import type { WebNoteStore } from '../../../store/web-store.ts';
import { EditorImageStatus } from './EditorImageStatus.tsx';
import { DocEditorPopovers } from './DocEditorPopovers.tsx';
import { DocHead } from '../DocHead.tsx';
import { useDocLiveStats } from '../useDocLiveStats.ts';
import type { EditorRefLinks } from './refLinks.ts';
import { useDocRefPicker } from './useDocRefPicker.tsx';
import { DocTitleField } from './DocTitleField.tsx';
import { EditorImageInput } from './EditorImageInput.tsx';
import { SourceEditor, type SourceEditorHandle } from './SourceEditor.tsx';
import { useDocImages } from './useDocImages.ts';
import { useDocFindLink } from './useDocFindLink.ts';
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
  onSetIcon: (icon: DocIcon | null) => void;
  onLiveOutline?: (toc: OutlineEntry[]) => void;
  initialCaret?: { x: number; y: number } | null;
  /** 编辑态选区问 AI（M104-06）：只在功能就绪时传入；不传时选区浮条不显示入口 */
  onAskSelection?: (text: string) => void;
  /** 摘成卡片：把选区或整块纯文本交给文档页生成带 doc: 回链的卡片 */
  onExtractCard?: (text: string) => void;
  /** 进入编辑态时在文末追加的 Markdown 块（M104-08 要点插入）：只追加一次，走事务可 ⌘Z 撤销 */
  initialAppend?: string | null;
  onInitialAppend?: () => void;
}

export type EditorMode = 'wysiwyg' | 'source';

export interface DocEditorHandle {
  finish(): void;
  flush(): void;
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
  onSetIcon,
  onLiveOutline,
  initialCaret = null,
  onAskSelection,
  onExtractCard,
  initialAppend = null,
  onInitialAppend,
}: Props, ref) {
  const initialSupport = useMemo(() => analyzeWysiwygSupport(doc.content), [doc.id]);
  const [title, setTitle] = useState(doc.title);
  const [savedAt, setSavedAt] = useState(doc.updatedAt);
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
          const saved = updateDoc(store, doc.id, { title: draft.title, content: draft.content, attachmentIds }, { newId: uuidv7 });
          linkAttachmentsToDoc(attachmentIds, doc.id);
          setSavedAt(saved.updatedAt);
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
  const live = useDocLiveStats(doc.id, doc.title, doc.content, onLiveOutline);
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
  const [slashOpen, setSlashOpen] = useState(false);
  const [bodyEmpty, setBodyEmpty] = useState(() => doc.content.trim().length === 0);
  const [contentLength, setContentLength] = useState(() => doc.content.length);
  const [saveError, setSaveError] = useState('');
  const [titleNotice, setTitleNotice] = useState('');
  const [appendNotice, setAppendNotice] = useState(false);
  const schedule = useCallback((nextTitle: string, nextContent: string) => {
    saver.current?.schedule({ title: nextTitle, content: nextContent });
  }, []);
  const finish = useCallback(() => {
    // 事务（替换 / 插入 / ⌘Z）后 listener 回报可能还没到：退出前先取编辑器当前 Markdown，避免保存旧稿
    if (mode === 'wysiwyg') {
      const current = wyRef.current?.getMarkdown();
      if (current !== undefined && current !== contentRef.current) {
        contentRef.current = current;
        saver.current?.schedule({ title: titleRef.current, content: current });
      }
    }
    saver.current?.flush();
    exitRef.current();
  }, [mode]);
  const onTitleChange = (value: string) => {
    titleRef.current = value;
    setTitle(value);
    if (titleNotice.length > 0) setTitleNotice('');
    schedule(value, contentRef.current);
    live.schedule(value, contentRef.current);
  };
  const onContentChange = (markdown: string) => {
    if (markdown === contentRef.current) return;
    contentRef.current = markdown;
    setBodyEmpty(markdown.trim().length === 0);
    setContentLength(markdown.length);
    schedule(titleRef.current, markdown);
    live.schedule(titleRef.current, markdown);
  };
  // 要点插入：所见即所得由 WysiwygEditor 就绪后追加；源码模式在此兜底追加
  useEffect(() => {
    if (!initialAppend || mode !== 'source') return;
    const base = contentRef.current.replace(/\s+$/, '');
    const next = `${base}${base.length > 0 ? '\n' : ''}${initialAppend.replace(/^\n+/, '')}`;
    contentRef.current = next;
    onContentChange(next);
    setAppendNotice(true);
    onInitialAppend?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialAppend, mode]);
  useEffect(() => {
    if (!appendNotice) return;
    const timer = window.setTimeout(() => setAppendNotice(false), 5000);
    return () => window.clearTimeout(timer);
  }, [appendNotice]);
  const handleAppendDone = useCallback(() => {
    setAppendNotice(true);
    onInitialAppend?.();
  }, [onInitialAppend]);
  const findLink = useDocFindLink({ mode, wyRef, srcRef });
  const { findOpen, replaceOpen, query, replacement, total, index, findMsg, linkOpen, linkTarget } = findLink;
  const { openFind, closeFind, openLink, closeLink, applyLink } = findLink;
  const { onFindUpdate, onQueryChange, onNext, onPrev, onReplaceOne, onReplaceAll } = findLink;

  const switchMode = useCallback((next: EditorMode) => {
    if (next === mode) return;
    findLink.setFindOpen(false);
    findLink.setReplaceOpen(false);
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

  useEffect(() => {
    onModeChange?.(mode);
  }, [mode, onModeChange]);

  useImperativeHandle(ref, () => ({ finish, flush: () => saver.current?.flush(), openFind, setMode: switchMode }), [finish, openFind, switchMode]);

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
    align: (align) => wyRef.current?.align(align),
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
      // 用户在首帧内已把焦点放进输入框/可编辑区（如标题框）时不抢焦点，避免输入落进正文（M95-05）
      const active = document.activeElement as HTMLElement | null;
      if (active && active !== document.body && (active.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName))) return;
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
      <DocHead
        icon={doc.icon}
        onIconChange={onSetIcon}
        words={live.stats.words}
        updatedAt={savedAt}
        title={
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
        }
      />
      <EditorImageStatus
        processing={images.processing}
        notice={images.notice}
        failures={images.failures}
        onRetry={images.retry}
      />
      {appendNotice ? (
        <div className="docs-append-notice" role="status">
          {DOC_DIGEST_INSERT_COPY.done}
        </div>
      ) : null}
      <DocEditorPopovers
        find={
          findOpen && mode === 'wysiwyg'
            ? {
                replaceOpen, query, replacement, total, index,
                titleHit: query.length > 0 && titleHasMatch(titleRef.current, query),
                message: findMsg,
                onChangeQuery: onQueryChange,
                onChangeReplacement: findLink.setReplacement,
                onPrev, onNext, onReplaceOne, onReplaceAll, onClose: closeFind,
                onToggleReplace: () => findLink.setReplaceOpen((v) => !v),
              }
            : null
        }
        link={
          linkOpen && linkTarget
            ? {
                initialText: linkTarget.text,
                initialHref: linkTarget.href,
                readOnlyText: linkTarget.readOnlyText,
                anchor: linkTarget.anchor,
                onApply: applyLink,
                onClose: closeLink,
              }
            : null
        }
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
            onAskSelection={onAskSelection}
            onExtractCard={onExtractCard}
            appendOnReady={initialAppend}
            onAppendDone={handleAppendDone}
            refLinks={refLinks}
            initialCaret={initialCaret}
            onOverlayChange={setSlashOpen}
            hideSelectionBar={findOpen || linkOpen}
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
