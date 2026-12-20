import { useEffect, useMemo, useRef, useState } from 'react';
import { graphemeLength, HARD_LENGTH_LIMIT, SOFT_LENGTH_HINT } from '@note/core';
import { COPY, placeholderAt, tagComposerHint } from '../design/copy.ts';
import {
  applyTagCompletion,
  createTagOption,
  detectTagToken,
  filterTagCandidates,
  type TagCandidate,
} from '../domain/tags/tagCompletion.ts';
import { useComposerImages } from '../hooks/useComposerImages.ts';
import { minCapsuleDate, resolveCapsuleUnlockAt } from '../domain/notes/capsules.ts';
import { IconImage, IconLock, IconSend } from './Icon.tsx';

interface Props {
  onSubmit: (content: string, attachmentIds?: string[], unlockAt?: number | null) => void;
  onError?: (message: string) => void;
  placeholderIndex: number;
  hint?: string;
  /** 标签页：提交时自动附加的当前标签，显示在输入区顶部（参考 flomo） */
  tagName?: string;
  autoFocus?: boolean;
  /** 每次递增都会把焦点拉回输入框（⌘N / ⌘/） */
  focusTick?: number;
  draftKey?: string;
  /** 标签补全候选（按常用/最近排序） */
  tags?: TagCandidate[];
  /** PWA share target 预填文本：写入草稿与输入框并聚焦 */
  prefill?: string | null;
  onPrefillConsumed?: () => void;
}

const DRAFT_PREFIX = 'note.draft.';

interface CompletionOption {
  label: string;
  insert: string;
  meta: string;
}

export function Composer({ onSubmit, onError, placeholderIndex, hint, tagName, autoFocus, focusTick = 0, draftKey = 'main', tags = [], prefill = null, onPrefillConsumed }: Props) {
  const { images, processing, addFiles, removeImage, clearImages } = useComposerImages(onError ?? (() => undefined));
  const fileRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState<string>(() => {
    try {
      return localStorage.getItem(DRAFT_PREFIX + draftKey) ?? '';
    } catch {
      return '';
    }
  });
  const [composing, setComposing] = useState(false);
  const [justSent, setJustSent] = useState(false);
  const [caret, setCaret] = useState(0);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [capsuleOn, setCapsuleOn] = useState(false);
  const [capsuleDate, setCapsuleDate] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    try {
      if (value) localStorage.setItem(DRAFT_PREFIX + draftKey, value);
      else localStorage.removeItem(DRAFT_PREFIX + draftKey);
    } catch {
      // 配额不足时忽略草稿持久化
    }
  }, [value, draftKey]);

  useEffect(() => {
    if (autoFocus || focusTick > 0) ref.current?.focus();
  }, [autoFocus, focusTick]);

  useEffect(() => {
    if (!prefill) return;
    setValue((prev) => (prev.trim().length > 0 ? `${prev}\n${prefill}` : prefill));
    onPrefillConsumed?.();
    window.requestAnimationFrame(() => {
      const el = ref.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
  }, [prefill, onPrefillConsumed]);

  // 自动增高 1–8 行
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    const line = 30;
    const max = line * 8 + 24;
    el.style.height = `${Math.min(el.scrollHeight, max)}px`;
  }, [value]);

  const length = graphemeLength(value);
  const tooLong = length > HARD_LENGTH_LIMIT;
  const capsuleCheck = capsuleOn ? resolveCapsuleUnlockAt(capsuleDate, Date.now()) : null;
  const capsuleValid = !capsuleOn || capsuleCheck?.ok === true;
  const canSend = (value.trim().length > 0 || images.length > 0) && !tooLong && processing === 0 && capsuleValid;

  const token = composing ? null : detectTagToken(value, caret);
  const tokenId = token ? `${token.start}:${token.prefix}` : '';
  const showCompletion = token !== null && dismissed !== tokenId;
  const candidates = useMemo(() => (token ? filterTagCandidates(tags, token.prefix) : []), [token, tags]);
  const createNew = token ? createTagOption(token.prefix, candidates) : null;
  const options = useMemo<CompletionOption[]>(() => {
    const list: CompletionOption[] = candidates.map((c) => ({ label: `#${c.name}`, insert: c.name, meta: String(c.count) }));
    if (createNew) list.push({ label: `创建新标签 #${createNew}`, insert: createNew, meta: '新' });
    return list;
  }, [candidates, createNew]);
  const optionsOpen = showCompletion && options.length > 0;

  useEffect(() => {
    setActiveIndex(0);
  }, [tokenId]);

  const syncCaret = (el: HTMLTextAreaElement) => setCaret(el.selectionStart ?? el.value.length);

  const accept = (option: CompletionOption) => {
    if (!token) return;
    const res = applyTagCompletion(value, token, option.insert);
    setValue(res.value);
    setCaret(res.caret);
    setDismissed(null);
    setActiveIndex(0);
    window.requestAnimationFrame(() => {
      const el = ref.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(res.caret, res.caret);
    });
  };

  const insertTag = () => {
    const el = ref.current;
    const focused = document.activeElement === el;
    const start = focused ? (el?.selectionStart ?? value.length) : value.length;
    const end = focused ? (el?.selectionEnd ?? start) : start;
    const before = value.slice(0, start);
    const insert = `${before.length > 0 && !/\s$/.test(before) ? ' ' : ''}#`;
    const next = before + insert + value.slice(end);
    const caret = before.length + insert.length;
    setValue(next);
    setCaret(caret);
    window.requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(caret, caret);
    });
  };

  const send = () => {
    if (!canSend || composing) return;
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
    clearImages();
    setCapsuleOn(false);
    setCapsuleDate('');
    setCaret(0);
    setJustSent(true);
    window.setTimeout(() => setJustSent(false), 600);
    ref.current?.focus();
  };

  return (
    <section className="composer px-5 pt-[18px] pb-3.5" aria-label="写一张新卡片">
      {tagName && (
        <div className="composer-tag" title={tagComposerHint(tagName)}>
          <span aria-hidden="true">#</span>
          {tagName}
        </div>
      )}
      <div className="relative">
        <textarea
          ref={ref}
          value={value}
          onChange={(e) => {
            const next = e.target.value;
            setValue(next);
            syncCaret(e.target);
          }}
          onSelect={(e) => syncCaret(e.currentTarget)}
          onClick={(e) => syncCaret(e.currentTarget)}
          onKeyUp={(e) => {
            if (!['ArrowDown', 'ArrowUp', 'Enter', 'Escape', 'Tab'].includes(e.key)) syncCaret(e.currentTarget);
          }}
          onBlur={() => {
            if (token) setDismissed(tokenId);
          }}
          onCompositionStart={() => setComposing(true)}
          onCompositionEnd={(e) => {
            setComposing(false);
            syncCaret(e.currentTarget);
          }}
          onKeyDown={(e) => {
            if (composing || e.nativeEvent.isComposing) return;
            if (optionsOpen) {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((i) => (i + 1) % options.length);
                return;
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((i) => (i - 1 + options.length) % options.length);
                return;
              }
              if (e.key === 'Enter' || e.key === 'Tab') {
                e.preventDefault();
                const opt = options[activeIndex] ?? options[0];
                if (opt) accept(opt);
                return;
              }
              if (e.key === 'Escape') {
                e.preventDefault();
                setDismissed(tokenId);
                return;
              }
            }
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              send();
            }
          }}
          rows={1}
          placeholder={placeholderAt(placeholderIndex)}
          aria-label="卡片内容"
          aria-controls={optionsOpen ? 'composer-tag-listbox' : undefined}
          className="memo-content w-full resize-none bg-transparent text-[16.5px] leading-[1.8] text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]/65 focus-visible:outline-none"
        />
        {optionsOpen && (
          <ul id="composer-tag-listbox" role="listbox" aria-label="标签补全" className="popover">
            {options.map((opt, i) => (
              <li
                key={`${opt.insert}-${i}`}
                role="option"
                aria-selected={i === activeIndex}
                onMouseDown={(e) => {
                  e.preventDefault();
                  accept(opt);
                }}
                onMouseEnter={() => setActiveIndex(i)}
                className={`popover-option ${i === activeIndex ? 'is-active' : ''}`}
              >
                <span className="truncate">{opt.label}</span>
                <span className="tabular shrink-0 text-[11.5px] text-[var(--ink-muted)]">{opt.meta}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {(images.length > 0 || processing > 0) && (
        <div className="mt-2 flex flex-wrap gap-2" aria-label="待发送图片">
          {images.map((img) => (
            <div key={img.id} className="relative h-16 w-16 overflow-hidden rounded-[var(--radius-sm)] border border-[var(--line-hair)]">
              <img src={img.previewUrl} alt="" className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => removeImage(img.id)}
                aria-label="移除图片"
                className="absolute top-0.5 right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--ink)]/70 text-[11px] leading-none text-[var(--bg)]"
              >
                ×
              </button>
            </div>
          ))}
          {processing > 0 && (
            <div className="flex h-16 w-16 items-center justify-center rounded-[var(--radius-sm)] border border-dashed border-[var(--line-hair)] text-[11px] text-[var(--ink-muted)]">
              处理中…
            </div>
          )}
        </div>
      )}
      <div className="mt-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-[12px] text-[var(--ink-muted)]">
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
            onClick={() => fileRef.current?.click()}
            className="composer-tool"
            title={COPY.composerAddImage}
            aria-label={COPY.composerAddImage}
            disabled={processing > 0}
          >
            <IconImage size={14} />
            <span aria-hidden="true">{COPY.composerAddImage}</span>
          </button>
          <button
            type="button"
            onClick={insertTag}
            className="composer-tool"
            title="在正文中直接输入 #标签"
            aria-label={COPY.composerAddTag}
          >
            <span className="font-medium text-[var(--accent)]" aria-hidden="true">
              #
            </span>
            <span aria-hidden="true">{COPY.composerAddTag.replace(/^#\s*/, '')}</span>
          </button>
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
            className="composer-tool"
            title={COPY.composerCapsuleHint}
            aria-label={COPY.composerCapsule}
          >
            <IconLock size={14} />
            <span aria-hidden="true">{COPY.composerCapsule}</span>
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
          {length > 800 && (
            <span className={`tabular ${tooLong ? 'text-[var(--danger)]' : ''}`}>
              {length} / {HARD_LENGTH_LIMIT}
            </span>
          )}
          </div>
        <div className="flex items-center gap-3">
          {(hint || justSent) && (
            <span
              className="composer-hint hidden shrink-0 whitespace-nowrap text-[11.5px] tracking-[0.02em] text-[var(--ink-muted)] sm:inline"
              role={justSent ? 'status' : undefined}
              aria-live={justSent ? 'polite' : undefined}
            >
              {justSent ? <span className="animate-in text-[var(--accent)]">{COPY.savedLocal}</span> : hint}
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
            <IconSend size={16} />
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
          正文最多 {HARD_LENGTH_LIMIT} 字，当前 {length} 字。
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
