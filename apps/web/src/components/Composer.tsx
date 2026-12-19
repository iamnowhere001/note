import { useEffect, useRef, useState } from 'react';
import { graphemeLength, HARD_LENGTH_LIMIT, SOFT_LENGTH_HINT } from '@note/core';
import { COPY, placeholderAt } from '../copy.ts';

interface Props {
  onSubmit: (content: string) => void;
  placeholderIndex: number;
  hint?: string;
  autoFocus?: boolean;
  /** 每次递增都会把焦点拉回输入框（⌘N / ⌘/） */
  focusTick?: number;
  draftKey?: string;
}

const DRAFT_PREFIX = 'note.draft.';

export function Composer({ onSubmit, placeholderIndex, hint, autoFocus, focusTick = 0, draftKey = 'main' }: Props) {
  const [value, setValue] = useState<string>(() => {
    try {
      return localStorage.getItem(DRAFT_PREFIX + draftKey) ?? '';
    } catch {
      return '';
    }
  });
  const [composing, setComposing] = useState(false);
  const [justSent, setJustSent] = useState(false);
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
  const canSend = value.trim().length > 0 && !tooLong;

  const send = () => {
    if (!canSend || composing) return;
    onSubmit(value.trim());
    setValue('');
    setJustSent(true);
    window.setTimeout(() => setJustSent(false), 600);
    ref.current?.focus();
  };

  return (
    <section
      className="rounded-[14px] border border-[var(--line-strong)] bg-[var(--surface)] px-5 pt-4 pb-3 transition-shadow focus-within:shadow-[var(--shadow-overlay)]"
      aria-label="写一张新卡片"
    >
      <textarea
        ref={ref}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onCompositionStart={() => setComposing(true)}
        onCompositionEnd={() => setComposing(false)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !composing && !e.nativeEvent.isComposing) {
            e.preventDefault();
            send();
          }
        }}
        rows={1}
        placeholder={placeholderAt(placeholderIndex)}
        aria-label="卡片内容"
        className="memo-content w-full resize-none bg-transparent text-[17px] leading-[1.75] text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]/70 focus-visible:outline-none"
      />
      <div className="mt-2 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-[13px] text-[var(--ink-muted)]">
          <span className="select-none" title="在正文中直接输入 #标签">
            <span className="text-[var(--accent)]">#</span> 标签
          </span>
          {length > 800 && (
            <span className={`tabular ${tooLong ? 'text-[var(--danger)]' : ''}`}>
              {length} / {HARD_LENGTH_LIMIT}
            </span>
          )}
          {justSent && (
            <span role="status" aria-live="polite" className="toast-in text-[var(--accent)]">
              {COPY.savedLocal}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          {hint && <span className="hidden text-[12px] text-[var(--ink-muted)] sm:inline">{hint}</span>}
          <button
            type="button"
            onClick={send}
            disabled={!canSend}
            aria-label={COPY.send}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-[10px] border border-[var(--accent)] bg-[var(--accent)] px-4 text-[14px] font-medium text-[var(--bg)] transition-colors hover:border-[var(--accent-hover)] hover:bg-[var(--accent-hover)] active:translate-y-px disabled:cursor-not-allowed disabled:border-[var(--line-strong)] disabled:bg-transparent disabled:text-[var(--ink-muted)]"
          >
            {COPY.send}
            <span aria-hidden="true">↵</span>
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
    </section>
  );
}
