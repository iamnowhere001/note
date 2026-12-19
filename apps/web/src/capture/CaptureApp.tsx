/** 快捷记录小窗（v3.0 §3.9 / ADR-0010）：420×260 无边框紧凑输入，草稿保留、标签补全、⌘ Enter 发送并收起、Esc 收起 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { tagNameKey } from '@note/core';
import { COPY } from '../copy.ts';
import { CAPTURE_MIN_HEIGHT, captureHeight } from './captureSize.ts';
import { applyTagCompletion, createTagOption, detectTagToken, filterTagCandidates } from '../tagCompletion.ts';
import { tauriInvoke, tauriListen } from '../tauri.ts';
import { useTheme } from '../useTheme.ts';
import type { CaptureTag } from '../useCaptureInbox.ts';

const DRAFT_KEY = 'note.draft.capture';

function readDraft(): string {
  try {
    return localStorage.getItem(DRAFT_KEY) ?? '';
  } catch {
    return '';
  }
}

function writeDraft(value: string): void {
  try {
    if (value) localStorage.setItem(DRAFT_KEY, value);
    else localStorage.removeItem(DRAFT_KEY);
  } catch {
    // 配额不足时忽略草稿持久化
  }
}

function hideWindow(): void {
  void tauriInvoke('hide_capture').catch(() => undefined);
}

export function CaptureApp() {
  useTheme();
  const [value, setValue] = useState<string>(readDraft);
  const [tags, setTags] = useState<CaptureTag[]>([]);
  const [caret, setCaret] = useState(value.length);
  const [composing, setComposing] = useState(false);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [justSent, setJustSent] = useState(false);
  const sendingRef = useRef(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const mirrorRef = useRef<HTMLDivElement>(null);
  const lastHeightRef = useRef(CAPTURE_MIN_HEIGHT);

  useEffect(() => {
    writeDraft(value);
  }, [value]);

  // 按内容高度请求主进程调整小窗高度（输入框以外的固定高度 + 镜像文本高度，260–460 夹紧）
  const applyResize = useCallback(() => {
    const el = ref.current;
    const mirror = mirrorRef.current;
    if (!el || !mirror) return;
    const desired = captureHeight(window.innerHeight - el.clientHeight, mirror.scrollHeight);
    if (desired === lastHeightRef.current) return;
    lastHeightRef.current = desired;
    void tauriInvoke('resize_capture', { height: desired }).catch(() => undefined);
  }, []);

  // 内容变化（含删除变短）后轻微防抖再量；发送后的「已记下」停留期间不收缩，收起后再回到最小高度
  useEffect(() => {
    if (justSent) return;
    const id = window.setTimeout(applyResize, 80);
    return () => window.clearTimeout(id);
  }, [value, justSent, applyResize]);

  useEffect(() => {
    const focus = () => ref.current?.focus();
    focus();
    void tauriInvoke<CaptureTag[]>('get_capture_tags').then(setTags).catch(() => undefined);
    const applyPrefill = (text: string) => {
      if (!text) return;
      setValue(text);
      setCaret(text.length);
      window.requestAnimationFrame(() => {
        focus();
        ref.current?.setSelectionRange(text.length, text.length);
      });
    };
    void tauriInvoke<string | null>('take_capture_prefill')
      .then((text) => {
        if (text) applyPrefill(text);
      })
      .catch(() => undefined);
    let disposed = false;
    let unlistenPrefill: (() => void) | null = null;
    let unlistenFocus: (() => void) | null = null;
    void tauriListen<string>('capture-prefill', applyPrefill).then((fn) => {
      // 监听注册是异步的：若组件已卸载（如 StrictMode 首次挂载被清理），立即反注册避免泄漏
      if (disposed) fn();
      else unlistenPrefill = fn;
    });
    void tauriListen('capture-focus', () => {
      focus();
      window.setTimeout(applyResize, 60);
    }).then((fn) => {
      if (disposed) fn();
      else unlistenFocus = fn;
    });
    return () => {
      disposed = true;
      unlistenPrefill?.();
      unlistenFocus?.();
    };
  }, [applyResize]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !composing) {
        e.preventDefault();
        hideWindow();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [composing]);

  const candidates = useMemo(
    () => tags.map((t) => ({ key: t.key || tagNameKey(t.name), name: t.name, count: t.count })),
    [tags],
  );
  const token = composing ? null : detectTagToken(value, caret);
  const tokenId = token ? `${token.start}:${token.prefix}` : '';
  const showCompletion = token !== null && dismissed !== tokenId;
  const matches = useMemo(() => (token ? filterTagCandidates(candidates, token.prefix) : []), [token, candidates]);
  const createNew = token ? createTagOption(token.prefix, matches) : null;
  const options = useMemo(() => {
    const list = matches.map((c) => ({ label: `#${c.name}`, insert: c.name, meta: String(c.count) }));
    if (createNew) list.push({ label: `创建新标签 #${createNew}`, insert: createNew, meta: '新' });
    return list;
  }, [matches, createNew]);
  const optionsOpen = showCompletion && options.length > 0;

  useEffect(() => {
    setActiveIndex(0);
  }, [tokenId]);

  const syncCaret = (el: HTMLTextAreaElement) => setCaret(el.selectionStart ?? el.value.length);

  const accept = (option: { insert: string }) => {
    if (!token) return;
    const res = applyTagCompletion(value, token, option.insert);
    setValue(res.value);
    setCaret(res.caret);
    setDismissed(null);
    setActiveIndex(0);
    window.requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(res.caret, res.caret);
    });
  };

  const insertTag = () => {
    const start = ref.current?.selectionStart ?? value.length;
    const end = ref.current?.selectionEnd ?? start;
    const before = value.slice(0, start);
    const insert = `${before.length > 0 && !/\s$/.test(before) ? ' ' : ''}#`;
    setValue(before + insert + value.slice(end));
    const nextCaret = before.length + insert.length;
    setCaret(nextCaret);
    window.requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(nextCaret, nextCaret);
    });
  };

  const send = () => {
    if (sendingRef.current) return;
    const text = value.trim();
    if (!text) return;
    sendingRef.current = true;
    void tauriInvoke('capture_submit', { text })
      .then(() => {
        setValue('');
        writeDraft('');
        setCaret(0);
        setJustSent(true);
        window.setTimeout(() => {
          setJustSent(false);
          sendingRef.current = false;
          hideWindow();
        }, 600);
      })
      .catch(() => {
        sendingRef.current = false;
      });
  };

  const canSend = value.trim().length > 0 && !justSent;

  return (
    <div className="capture-shell text-[var(--ink)]">
      <div
        data-tauri-drag-region
        className="capture-drag mb-1 flex items-center justify-between text-[11.5px] tracking-[0.04em] text-[var(--ink-muted)]"
      >
        <span className="font-display font-semibold text-[var(--ink)]">
          note<span className="text-[var(--accent)]">.</span>
        </span>
        <span>{COPY.captureLabel}</span>
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col">
        <textarea
          ref={ref}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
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
                e.stopPropagation();
                setDismissed(tokenId);
                return;
              }
            }
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              send();
            }
          }}
          rows={4}
          placeholder={COPY.capturePlaceholder}
          aria-label="快捷记录内容"
          aria-autocomplete="list"
          aria-expanded={optionsOpen}
          className="w-full flex-1 resize-none bg-transparent text-[15.5px] leading-[1.75] text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]/65"
        />
        <div ref={mirrorRef} aria-hidden="true" className="capture-mirror">
          {value}
          {'\n'}
        </div>
        {optionsOpen && (
          <ul
            role="listbox"
            aria-label="标签补全"
            className="popover"
            style={{ top: 'auto', bottom: '100%', marginTop: 0, marginBottom: 6 }}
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
                className={`popover-option ${i === activeIndex ? 'is-active' : ''}`}
              >
                <span className="truncate">{opt.label}</span>
                <span className="tabular shrink-0 text-[11.5px] text-[var(--ink-muted)]">{opt.meta}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 border-t border-[var(--line-hair)] pt-2">
        <div className="flex items-center gap-2.5 text-[12px] text-[var(--ink-muted)]">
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
          {justSent ? (
            <span role="status" aria-live="polite" className="toast-in text-[var(--accent)]">
              {COPY.savedLocal}
            </span>
          ) : (
            <span className="truncate text-[11px] tracking-[0.02em]">{COPY.captureHint}</span>
          )}
        </div>
        <button type="button" onClick={send} disabled={!canSend} aria-label={COPY.captureSubmit} className="btn btn-primary btn-sm">
          {COPY.send}
          <span className="text-[11px] opacity-65" aria-hidden="true">
            ↵
          </span>
        </button>
      </div>
    </div>
  );
}
