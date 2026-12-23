import { useEffect, useRef, useState, type DragEvent } from 'react';
import { HARD_LENGTH_LIMIT, SOFT_LENGTH_HINT } from '@note/core';
import { composerCountLabel, composerCountShort, composerHintFor, COPY, lengthLimitOver, placeholderAt } from '../design/copy.ts';
import { modifierKeyLabel } from '../domain/prefs/shortcutPrefs.ts';
import type { TagCandidate } from '../domain/tags/tagCompletion.ts';
import type { MentionTarget } from '../domain/rich/mention.ts';
import { escapeRichText, isRichEmpty, richVisibleLength } from '../domain/rich/richText.ts';
import { useComposerImages } from '../hooks/useComposerImages.ts';
import { minCapsuleDate, resolveCapsuleUnlockAt } from '../domain/notes/capsules.ts';
import { RichEditor, type RichEditorHandle } from './rich/RichEditor.tsx';
import { RichFormatBar } from './rich/RichFormatBar.tsx';
import { RichTools } from './rich/RichTools.tsx';
import { INITIAL_FORMAT_STATE, type FormatCommand, type FormatState } from './rich/richSelection.ts';
import { IconLock, IconSend } from './Icon.tsx';

interface Props {
  onSubmit: (content: string, attachmentIds?: string[], unlockAt?: number | null) => void;
  onError?: (message: string) => void;
  placeholderIndex: number;
  /** 标签页：空草稿时把 `#当前标签` 写进正文开头，与笔记里的 #标签 同一套解析 / 着色 / 补全逻辑，可直接在正文里修改或删除 */
  defaultTag?: string;
  autoFocus?: boolean;
  /** 每次递增都会把焦点拉回输入框（⌘N / ⌘/） */
  focusTick?: number;
  draftKey?: string;
  /** 标签补全候选（按常用/最近排序） */
  tags?: TagCandidate[];
  /** @memo 提及候选（最近可见卡片，按时间倒序） */
  mentionNotes?: MentionTarget[];
  /** PWA share target 预填文本：写入草稿与输入框并聚焦 */
  prefill?: string | null;
  onPrefillConsumed?: () => void;
}

const DRAFT_PREFIX = 'note.draft.';

export function Composer({
  onSubmit,
  onError,
  placeholderIndex,
  defaultTag,
  autoFocus,
  focusTick = 0,
  draftKey = 'main',
  tags = [],
  mentionNotes = [],
  prefill = null,
  onPrefillConsumed,
}: Props) {
  const { images, processing, addFiles, removeImage, clearImages } = useComposerImages(onError ?? (() => undefined));
  const fileRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<RichEditorHandle>(null);
  const seedValue = defaultTag ? `${escapeRichText(`#${defaultTag}`)}\n` : '';
  const [value, setValue] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(DRAFT_PREFIX + draftKey);
      if (saved) return saved;
    } catch {
      // 忽略草稿读取失败
    }
    return seedValue;
  });
  const [justSent, setJustSent] = useState(false);
  const [capsuleOn, setCapsuleOn] = useState(false);
  const [capsuleDate, setCapsuleDate] = useState('');
  const [formatOpen, setFormatOpen] = useState(false);
  const [formatState, setFormatState] = useState<FormatState>(INITIAL_FORMAT_STATE);
  const [dragOver, setDragOver] = useState(false);
  const mod = modifierKeyLabel(typeof navigator === 'undefined' ? '' : navigator.platform);
  const seedOnly = seedValue.length > 0 && value.trim() === seedValue.trim();

  // 草稿落盘防抖：每次按键同步写 localStorage 会在 WKWebView 主线程触发磁盘写；停顿后再写，清空/仅剩默认标签草稿立即生效
  const draftRef = useRef({ key: draftKey, value, seed: seedValue });
  draftRef.current = { key: draftKey, value, seed: seedValue };
  useEffect(() => {
    if (!value || seedOnly) {
      try {
        localStorage.removeItem(DRAFT_PREFIX + draftKey);
      } catch {
        // 配额不足时忽略草稿持久化
      }
      return;
    }
    const id = window.setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_PREFIX + draftKey, value);
      } catch {
        // 配额不足时忽略草稿持久化
      }
    }, 320);
    return () => window.clearTimeout(id);
  }, [value, draftKey, seedOnly]);
  // 离开输入台（切换视图/关闭）时把还没落盘的草稿补写一次，避免丢最后几个字
  useEffect(
    () => () => {
      const { key, value: pending, seed } = draftRef.current;
      if (!pending || (seed.length > 0 && pending.trim() === seed.trim())) return;
      try {
        localStorage.setItem(DRAFT_PREFIX + key, pending);
      } catch {
        // 忽略
      }
    },
    [],
  );

  useEffect(() => {
    if (focusTick > 0) editorRef.current?.focusEnd();
  }, [focusTick]);

  useEffect(() => {
    if (!prefill) return;
    const escaped = escapeRichText(prefill);
    setValue((prev) => (prev.trim().length > 0 ? `${prev}\n${escaped}` : escaped));
    onPrefillConsumed?.();
    window.requestAnimationFrame(() => editorRef.current?.focusEnd());
  }, [prefill, onPrefillConsumed]);

  const length = seedOnly ? 0 : richVisibleLength(value);
  const tooLong = length > HARD_LENGTH_LIMIT;
  const capsuleCheck = capsuleOn ? resolveCapsuleUnlockAt(capsuleDate, Date.now()) : null;
  const capsuleValid = !capsuleOn || capsuleCheck?.ok === true;
  const emptyText = isRichEmpty(value) || seedOnly;
  const canSend = (!emptyText || images.length > 0) && !tooLong && processing === 0 && capsuleValid;

  const exec = (cmd: FormatCommand) => editorRef.current?.exec(cmd);

  const send = () => {
    if (!canSend) return;
    let unlockAt: number | null = null;
    if (capsuleOn) {
      const checked = resolveCapsuleUnlockAt(capsuleDate, Date.now());
      if (!checked.ok) {
        onError?.(checked.reason === 'past' ? COPY.capsuleDatePast : COPY.capsuleDateMissing);
        return;
      }
      unlockAt = checked.unlockAt;
    }
    try {
      onSubmit(value.trim(), images.map((i) => i.id), unlockAt);
    } catch {
      // 本地写入失败时保留输入内容，由上层提示
      return;
    }
    setValue(seedValue);
    setFormatOpen(false);
    clearImages();
    setCapsuleOn(false);
    setCapsuleDate('');
    setJustSent(true);
    window.setTimeout(() => setJustSent(false), 600);
    editorRef.current?.focus();
    window.requestAnimationFrame(() => editorRef.current?.focusEnd());
  };

  const onDragOver = (e: DragEvent<HTMLElement>) => {
    if (!Array.from(e.dataTransfer.types).includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!dragOver) setDragOver(true);
  };

  const onDragLeave = (e: DragEvent<HTMLElement>) => {
    const next = e.relatedTarget;
    if (next instanceof Node && e.currentTarget.contains(next)) return;
    setDragOver(false);
  };

  const onDrop = (e: DragEvent<HTMLElement>) => {
    if (!Array.from(e.dataTransfer.types).includes('Files')) return;
    e.preventDefault();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith('image/'));
    if (files.length > 0) void addFiles(files);
  };

  const hasHints = length > SOFT_LENGTH_HINT || tooLong || capsuleOn;

  return (
    <section
      className="composer"
      aria-label={COPY.composerRegion}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {dragOver && (
        <div className="capture-drop-overlay" aria-hidden="true">
          {COPY.composerDropImage}
        </div>
      )}
      <RichEditor
        ref={editorRef}
        value={value}
        onChange={setValue}
        ariaLabel={COPY.composerInput}
        placeholder={placeholderAt(placeholderIndex)}
        autoFocus={autoFocus}
        maxHeight={280}
        tags={tags}
        mentionTargets={mentionNotes}
        onSubmit={send}
        onFormatStateChange={setFormatState}
        onPasteImages={(files) => void addFiles(files)}
        className="w-full"
      />
      {formatOpen && (
        <RichFormatBar
          className="composer-format-bar mt-1.5"
          state={formatState}
          onExec={exec}
          onDivider={() => editorRef.current?.insertDivider()}
        />
      )}
      {(images.length > 0 || processing > 0) && (
        <div className="composer-pending mt-2 flex flex-wrap gap-2" role="group" aria-label={COPY.composerPendingImages}>
          {images.map((img) => (
            <div key={img.id} className="relative h-16 w-16 overflow-hidden rounded-[var(--radius-sm)] border border-[var(--line-hair)]">
              <img src={img.previewUrl} alt={COPY.imageAlt} className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => removeImage(img.id)}
                aria-label={COPY.composerRemoveImage}
                className="composer-image-remove absolute top-0.5 right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--ink)]/70 text-[11px] leading-none text-[var(--bg)]"
              >
                ×
              </button>
            </div>
          ))}
          {processing > 0 && (
            <div className="flex h-16 w-16 items-center justify-center rounded-[var(--radius-sm)] border border-dashed border-[var(--line-hair)] text-[11px] text-[var(--ink-muted)]">
              {COPY.composerProcessing}
            </div>
          )}
        </div>
      )}
      <div className="composer-footer mt-3 flex items-center justify-between gap-3 max-[767px]:contents pointer-coarse:contents">
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          multiple
          className="hidden"
          onChange={(e) => {
            const files = e.target.files;
            if (files) void addFiles(files);
            e.target.value = '';
          }}
        />
        <RichTools
          state={formatState}
          formatOpen={formatOpen}
          onToggleFormat={() => setFormatOpen((v) => !v)}
          onExec={exec}
          onInsertTag={() => editorRef.current?.insertText('#', { spaceBefore: true })}
          onInsertMention={() => editorRef.current?.insertText('@', { spaceBefore: true })}
          onPickImage={() => fileRef.current?.click()}
          imageDisabled={processing > 0}
        >
          <span className="composer-tool-sep mx-0 h-4 w-px shrink-0 bg-[var(--line-hair)]" aria-hidden="true" />
          <button
            type="button"
            aria-pressed={capsuleOn}
            onClick={() => {
              setCapsuleOn((on) => {
                if (!on) setCapsuleDate(minCapsuleDate(Date.now()));
                else setCapsuleDate('');
                return !on;
              });
            }}
            className="composer-tool composer-tool-icon"
            title={COPY.composerCapsuleHint}
            aria-label={COPY.composerCapsule}
          >
            <IconLock size={19} />
          </button>
          {capsuleOn && (
            <input
              type="date"
              className="capsule-date"
              value={capsuleDate}
              min={minCapsuleDate(Date.now())}
              onChange={(e) => setCapsuleDate(e.target.value)}
              aria-label={COPY.composerCapsuleDate}
              title={COPY.composerCapsuleHint}
            />
          )}
        </RichTools>
        <div className="composer-actions flex shrink-0 items-center gap-2.5">
          {length > 0 && (
            <span className={`tabular text-[12px] ${tooLong ? 'text-[var(--danger)]' : 'text-[var(--ink-muted)]'}`} aria-label={composerCountLabel(length)}>
              {length > 800 ? `${length} / ${HARD_LENGTH_LIMIT}` : composerCountShort(length)}
            </span>
          )}
          <span className="kbd composer-kbd" aria-hidden="true" title={composerHintFor(mod)}>
            {mod}↵
          </span>
          <button
            type="button"
            onClick={send}
            disabled={!canSend}
            aria-label={COPY.send}
            title={composerHintFor(mod)}
            className={`btn btn-primary btn-sm composer-send${justSent ? ' is-sent' : ''}`}
          >
            <IconSend size={18} />
            <span className="composer-send-label">{COPY.send}</span>
          </button>
        </div>
      </div>
      {hasHints && (
        <div className="composer-hints">
          {length > SOFT_LENGTH_HINT && !tooLong && (
            <p className="mt-1 text-[12px] text-[var(--ink-muted)]" role="status">
              {COPY.longHint}
            </p>
          )}
          {tooLong && (
            <p className="mt-1 text-[12px] text-[var(--danger)]" role="alert">
              {lengthLimitOver(length)}
            </p>
          )}
          {capsuleOn && (
            <p className="mt-1 text-[12px] text-[var(--ink-muted)]" role="status">
              {COPY.composerCapsuleHint}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
