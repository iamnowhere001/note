import { useEffect, useRef, useState } from 'react';
import { HARD_LENGTH_LIMIT, SOFT_LENGTH_HINT } from '@note/core';
import { composerCountLabel, COPY, lengthLimitOver, placeholderAt, tagComposerHint } from '../design/copy.ts';
import type { TagCandidate } from '../domain/tags/tagCompletion.ts';
import { parseComposerTagInput } from '../domain/tags/tagRename.ts';
import type { MentionTarget } from '../domain/rich/mention.ts';
import { escapeRichText, isRichEmpty, richVisibleLength } from '../domain/rich/richText.ts';
import { useComposerImages } from '../hooks/useComposerImages.ts';
import { minCapsuleDate, resolveCapsuleUnlockAt } from '../domain/notes/capsules.ts';
import { RichEditor, type RichEditorHandle } from './rich/RichEditor.tsx';
import { RichFormatBar } from './rich/RichFormatBar.tsx';
import { INITIAL_FORMAT_STATE, type FormatCommand, type FormatState } from './rich/richSelection.ts';
import {
  IconAt,
  IconBulletList,
  IconEdit,
  IconFormat,
  IconImage,
  IconLock,
  IconOrderedList,
  IconSend,
} from './Icon.tsx';

interface Props {
  onSubmit: (content: string, attachmentIds?: string[], unlockAt?: number | null) => void;
  onError?: (message: string) => void;
  placeholderIndex: number;
  /** 标签页：提交时自动附加的当前标签，显示在输入区顶部（参考 flomo）；点击可修改 */
  tagName?: string;
  /** 标签页：修改输入台顶部将自动附加的标签（空字符串表示本次不附加标签） */
  onTagChange?: (tagName: string) => void;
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
  tagName,
  onTagChange,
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
  const [value, setValue] = useState<string>(() => {
    try {
      return localStorage.getItem(DRAFT_PREFIX + draftKey) ?? '';
    } catch {
      return '';
    }
  });
  const [justSent, setJustSent] = useState(false);
  const [capsuleOn, setCapsuleOn] = useState(false);
  const [capsuleDate, setCapsuleDate] = useState('');
  const [formatOpen, setFormatOpen] = useState(false);
  const [formatState, setFormatState] = useState<FormatState>(INITIAL_FORMAT_STATE);
  const [tagEditing, setTagEditing] = useState(false);
  const [tagInput, setTagInput] = useState(tagName ?? '');
  const [tagError, setTagError] = useState<string | null>(null);
  const tagInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!tagEditing) setTagInput(tagName ?? '');
  }, [tagName, tagEditing]);

  useEffect(() => {
    if (!tagEditing) return;
    tagInputRef.current?.focus();
    tagInputRef.current?.select();
  }, [tagEditing]);

  const startTagEdit = () => {
    setTagInput(tagName ?? '');
    setTagError(null);
    setTagEditing(true);
  };

  const commitTag = (strict: boolean) => {
    const parsed = parseComposerTagInput(tagInput);
    if (!parsed.ok) {
      if (parsed.error === 'empty') {
        onTagChange?.('');
        setTagEditing(false);
        setTagError(null);
        return;
      }
      if (strict) {
        setTagError(COPY.tagRenameInvalid);
        return;
      }
      setTagEditing(false);
      setTagError(null);
      return;
    }
    onTagChange?.(parsed.name);
    setTagEditing(false);
    setTagError(null);
  };

  // 草稿落盘防抖：每次按键同步写 localStorage 会在 WKWebView 主线程触发磁盘写；停顿后再写，清空草稿立即生效
  const draftRef = useRef({ key: draftKey, value });
  draftRef.current = { key: draftKey, value };
  useEffect(() => {
    if (!value) {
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
  }, [value, draftKey]);
  // 离开输入台（切换视图/关闭）时把还没落盘的草稿补写一次，避免丢最后几个字
  useEffect(
    () => () => {
      const { key, value: pending } = draftRef.current;
      if (!pending) return;
      try {
        localStorage.setItem(DRAFT_PREFIX + key, pending);
      } catch {
        // 忽略
      }
    },
    [],
  );

  useEffect(() => {
    if (focusTick > 0) editorRef.current?.focus();
  }, [focusTick]);

  useEffect(() => {
    if (!prefill) return;
    const escaped = escapeRichText(prefill);
    setValue((prev) => (prev.trim().length > 0 ? `${prev}\n${escaped}` : escaped));
    onPrefillConsumed?.();
    window.requestAnimationFrame(() => editorRef.current?.focusEnd());
  }, [prefill, onPrefillConsumed]);

  const length = richVisibleLength(value);
  const tooLong = length > HARD_LENGTH_LIMIT;
  const capsuleCheck = capsuleOn ? resolveCapsuleUnlockAt(capsuleDate, Date.now()) : null;
  const capsuleValid = !capsuleOn || capsuleCheck?.ok === true;
  const emptyText = isRichEmpty(value);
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
    setValue('');
    setFormatOpen(false);
    clearImages();
    setCapsuleOn(false);
    setCapsuleDate('');
    setJustSent(true);
    window.setTimeout(() => setJustSent(false), 600);
    editorRef.current?.focus();
  };

  return (
    <section className="composer" aria-label={COPY.composerRegion}>
      {tagName !== undefined && (tagName.length > 0 || onTagChange) && (
        <div className="composer-tag-row">
          {tagEditing ? (
            <div className="composer-tag is-editing">
              <span aria-hidden="true">#</span>
              <input
                ref={tagInputRef}
                value={tagInput}
                onChange={(e) => {
                  setTagInput(e.target.value);
                  if (tagError) setTagError(null);
                }}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitTag(true);
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    e.stopPropagation();
                    setTagEditing(false);
                    setTagError(null);
                  }
                }}
                onBlur={() => {
                  if (tagEditing) commitTag(false);
                }}
                className="composer-tag-input"
                aria-label={COPY.composerTagEdit}
                aria-invalid={tagError ? true : undefined}
                maxLength={40}
                spellCheck={false}
                autoComplete="off"
              />
            </div>
          ) : tagName.length > 0 ? (
            onTagChange ? (
              <button type="button" className="composer-tag" title={tagComposerHint(tagName)} onClick={startTagEdit}>
                <span aria-hidden="true">#</span>
                {tagName}
                <IconEdit size={11} className="composer-tag-edit" />
              </button>
            ) : (
              <div className="composer-tag" title={tagComposerHint(tagName)}>
                <span aria-hidden="true">#</span>
                {tagName}
              </div>
            )
          ) : (
            <button type="button" className="composer-tag is-empty" onClick={startTagEdit}>
              <span aria-hidden="true">#</span>
              {COPY.composerTagAdd}
            </button>
          )}
          {tagError && (
            <p className="composer-tag-error" role="alert">
              {tagError}
            </p>
          )}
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
        className="w-full"
      />
      {formatOpen && <RichFormatBar className="composer-format-bar mt-1.5" state={formatState} onExec={exec} />}
      {(images.length > 0 || processing > 0) && (
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={COPY.composerPendingImages}>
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
      <div className="composer-footer mt-3 flex items-center justify-between gap-3">
        <div className="composer-tools flex items-center text-[12px] text-[var(--ink-muted)]">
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
          <button
            type="button"
            onClick={() => editorRef.current?.insertText('#', { spaceBefore: true })}
            className="composer-tool composer-tool-icon"
            title={COPY.composerAddTag}
            aria-label={COPY.composerAddTag}
          >
            <span className="text-[17px] font-medium leading-none text-[var(--accent)]" aria-hidden="true">
              #
            </span>
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="composer-tool composer-tool-icon"
            title={COPY.composerAddImage}
            aria-label={COPY.composerAddImage}
            disabled={processing > 0}
          >
            <IconImage size={17} />
          </button>
          <span className="composer-tool-sep mx-0.5 h-4 w-px shrink-0 bg-[var(--line-hair)]" aria-hidden="true" />
          <button
            type="button"
            aria-pressed={formatOpen}
            onClick={() => setFormatOpen((v) => !v)}
            className="composer-tool composer-tool-icon"
            title={COPY.composerFormat}
            aria-label={COPY.composerFormat}
          >
            <IconFormat size={17} />
          </button>
          <button
            type="button"
            aria-pressed={formatState.bullet}
            onClick={() => exec('bullet')}
            className="composer-tool composer-tool-icon"
            title={COPY.composerBulletList}
            aria-label={COPY.composerBulletList}
          >
            <IconBulletList size={17} />
          </button>
          <button
            type="button"
            aria-pressed={formatState.ordered}
            onClick={() => exec('ordered')}
            className="composer-tool composer-tool-icon"
            title={COPY.composerOrderedList}
            aria-label={COPY.composerOrderedList}
          >
            <IconOrderedList size={17} />
          </button>
          <span className="composer-tool-sep mx-0.5 h-4 w-px shrink-0 bg-[var(--line-hair)]" aria-hidden="true" />
          <button
            type="button"
            onClick={() => editorRef.current?.insertText('@', { spaceBefore: true })}
            className="composer-tool composer-tool-icon"
            title={COPY.composerMention}
            aria-label={COPY.composerMention}
          >
            <IconAt size={17} />
          </button>
          <span className="composer-tool-sep mx-0.5 h-4 w-px shrink-0 bg-[var(--line-hair)]" aria-hidden="true" />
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
            <IconLock size={16} />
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
        </div>
        <div className="composer-actions flex shrink-0 items-center gap-2.5">
          {length > 0 && (
            <span className={`tabular text-[12px] ${tooLong ? 'text-[var(--danger)]' : 'text-[var(--ink-muted)]'}`} aria-label={composerCountLabel(length)}>
              {length > 800 ? `${length} / ${HARD_LENGTH_LIMIT}` : length}
            </span>
          )}
          <button
            type="button"
            onClick={send}
            disabled={!canSend}
            aria-label={COPY.send}
            title={COPY.composerHint}
            className={`btn btn-primary btn-sm composer-send${justSent ? ' is-sent' : ''}`}
          >
            <IconSend size={18} />
            <span className="composer-send-label">{COPY.send}</span>
          </button>
        </div>
      </div>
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
    </section>
  );
}
