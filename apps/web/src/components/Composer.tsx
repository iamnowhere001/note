import { useEffect, useMemo, useRef, useState } from 'react';
import { graphemeLength, HARD_LENGTH_LIMIT, SOFT_LENGTH_HINT } from '@note/core';
import { COPY, placeholderAt } from '../copy.ts';
import {
  applyTagCompletion,
  createTagOption,
  detectTagToken,
  filterTagCandidates,
  type TagCandidate,
} from '../tagCompletion.ts';

interface Props {
  onSubmit: (content: string) => void;
  placeholderIndex: number;
  hint?: string;
  autoFocus?: boolean;
  /** 每次递增都会把焦点拉回输入框（⌘N / ⌘/） */
  focusTick?: number;
  draftKey?: string;
  /** 标签补全候选（按常用/最近排序） */
  tags?: TagCandidate[];
}

const DRAFT_PREFIX = 'note.draft.';

interface CompletionOption {
  label: string;
  insert: string;
  meta: string;
}

export function Composer({ onSubmit, placeholderIndex, hint, autoFocus, focusTick = 0, draftKey = 'main', tags = [] }: Props) {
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

  const send = () => {
    if (!canSend || composing) return;
    try {
      onSubmit(value.trim());
    } catch {
      // 本地写入失败时保留输入内容，由上层提示
      return;
    }
    setValue('');
    setCaret(0);
    setJustSent(true);
    window.setTimeout(() => setJustSent(false), 600);
    ref.current?.focus();
  };

  return (
    <section
      className="rounded-[14px] border border-[var(--line-strong)] bg-[var(--surface)] px-5 pt-4 pb-3 transition-shadow focus-within:shadow-[var(--shadow-overlay)]"
      aria-label="写一张新卡片"
    >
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
          aria-autocomplete="list"
          aria-expanded={optionsOpen}
          className="memo-content w-full resize-none bg-transparent text-[17px] leading-[1.75] text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]/70 focus-visible:outline-none"
        />
        {optionsOpen && (
          <ul
            role="listbox"
            aria-label="标签补全"
            className="absolute top-full left-0 z-20 mt-1 max-h-[240px] w-[280px] max-w-full overflow-y-auto rounded-[12px] border border-[var(--line-strong)] bg-[var(--surface)] py-1 shadow-[var(--shadow-overlay)]"
          >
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
                className={`flex min-h-[36px] cursor-pointer items-center justify-between gap-2 px-3 text-[14px] ${
                  i === activeIndex ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--ink)]'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                <span className="tabular shrink-0 text-[12px] text-[var(--ink-muted)]">{opt.meta}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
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
