/** 快捷记录小窗（v3.0 §3.9 / ADR-0010）：420×260 无边框紧凑输入，草稿保留、标签补全、⌘ Enter 发送并收起、Esc 收起 */
import { useCallback, useEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent } from 'react';
import { tagNameKey } from '@note/core';
import { COPY } from '../design/copy.ts';
import { CAPTURE_MIN_HEIGHT, captureHeight } from './captureSize.ts';
import { canSubmitCapture, shouldPrefillClipboard } from './captureUtils.ts';
import { dictationAvailable, readVoiceEnabled, startSystemDictation, stopSystemDictation } from './dictation.ts';
import { CaptureImages } from './CaptureImages.tsx';
import { applyTagCompletion, createTagOption, detectTagToken, filterTagCandidates } from '../domain/tags/tagCompletion.ts';
import { tauriInvoke, tauriListen } from '../app/tauri.ts';
import { useComposerImages } from '../hooks/useComposerImages.ts';
import { useTheme } from '../hooks/useTheme.ts';
import type { CaptureTag } from '../hooks/useCaptureInbox.ts';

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
  const [imageError, setImageError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(() => readVoiceEnabled() && dictationAvailable());
  const [dictating, setDictating] = useState(false);
  const [voiceHint, setVoiceHint] = useState<string | null>(null);
  const holdingRef = useRef(false);
  const sendingRef = useRef(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const mirrorRef = useRef<HTMLDivElement>(null);
  const lastHeightRef = useRef(CAPTURE_MIN_HEIGHT);
  const valueRef = useRef(value);
  valueRef.current = value;
  const lastClipboardRef = useRef('');
  const { images, processing, addFiles, removeImage, clearImages } = useComposerImages((message) => setImageError(message));

  // 草稿落盘防抖：小窗里逐字同步写 localStorage 会阻塞主线程；停顿后再写，清空草稿立即生效
  const draftRef = useRef(value);
  draftRef.current = value;
  useEffect(() => {
    if (!value) {
      writeDraft('');
      return;
    }
    const id = window.setTimeout(() => writeDraft(value), 220);
    return () => window.clearTimeout(id);
  }, [value]);
  useEffect(() => {
    const flush = () => writeDraft(draftRef.current);
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, []);

  // 设置里切换「语音便签」后，小窗再次被唤起（获得焦点）时按最新偏好显示按钮
  useEffect(() => {
    const onFocus = () => setVoiceEnabled(readVoiceEnabled() && dictationAvailable());
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  // 语音便签（M7-06）：按住 → 尝试启动系统听写；松开 → 结束。不录音、不存音频，识别文字由系统直接敲进输入框
  const beginDictation = () => {
    if (holdingRef.current) return;
    holdingRef.current = true;
    setVoiceHint(null);
    setDictating(true);
    ref.current?.focus();
    void startSystemDictation().then((res) => {
      if (holdingRef.current && (!res.ok || !res.started)) {
        holdingRef.current = false;
        setDictating(false);
        setVoiceHint(COPY.captureVoiceFallback);
      }
    });
  };

  const endDictation = () => {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    setDictating(false);
    void stopSystemDictation();
  };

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

  // 内容变化（含删除变短、图片增减）后轻微防抖再量；发送后的「已记下」停留期间不收缩，收起后再回到最小高度
  useEffect(() => {
    if (justSent) return;
    const id = window.setTimeout(applyResize, 80);
    return () => window.clearTimeout(id);
  }, [value, images.length, processing, justSent, applyResize]);

  const applyPrefill = useCallback((text: string) => {
    if (!text) return;
    setValue(text);
    setCaret(text.length);
    window.requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(text.length, text.length);
    });
  }, []);

  // 唤起小窗且草稿为空时，把剪贴板文本预填进来（同一段剪贴板不重复预填）
  const tryClipboardPrefill = useCallback(() => {
    if (valueRef.current.trim().length > 0) return;
    void tauriInvoke<string | null>('read_clipboard_text')
      .then((text) => {
        if (!text) return;
        const clip = text.trim();
        if (!shouldPrefillClipboard(valueRef.current, clip, lastClipboardRef.current)) return;
        lastClipboardRef.current = clip;
        applyPrefill(clip);
      })
      .catch(() => undefined);
  }, [applyPrefill]);

  useEffect(() => {
    const focus = () => ref.current?.focus();
    focus();
    void tauriInvoke<CaptureTag[]>('get_capture_tags').then(setTags).catch(() => undefined);
    void tauriInvoke<string | null>('take_capture_prefill')
      .then((text) => {
        if (text) applyPrefill(text);
        else tryClipboardPrefill();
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
      tryClipboardPrefill();
    }).then((fn) => {
      if (disposed) fn();
      else unlistenFocus = fn;
    });
    return () => {
      disposed = true;
      unlistenPrefill?.();
      unlistenFocus?.();
    };
  }, [applyResize, applyPrefill, tryClipboardPrefill]);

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
    if (createNew) list.push({ label: `${COPY.composerCreateTag} #${createNew}`, insert: createNew, meta: COPY.composerCreateTagMeta });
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

  const addImageFiles = (files: File[]) => {
    if (files.length === 0) return;
    setImageError(null);
    void addFiles(files);
  };

  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const files: File[] = [];
    for (const item of Array.from(e.clipboardData.items)) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }
    if (files.length === 0) {
      for (const file of Array.from(e.clipboardData.files)) {
        if (file.type.startsWith('image/')) files.push(file);
      }
    }
    if (files.length === 0) return;
    e.preventDefault();
    addImageFiles(files);
  };

  const onDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!Array.from(e.dataTransfer.types).includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    setDragOver(true);
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    addImageFiles(Array.from(e.dataTransfer.files));
  };

  const send = () => {
    if (sendingRef.current) return;
    const text = value.trim();
    if (!canSubmitCapture(text, images.length, processing)) return;
    sendingRef.current = true;
    void tauriInvoke('capture_submit', { text, attachmentIds: images.map((i) => i.id) })
      .then(() => {
        setValue('');
        writeDraft('');
        clearImages();
        setImageError(null);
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

  const canSend = canSubmitCapture(value, images.length, processing) && !justSent;

  return (
    <div
      className={`capture-shell text-[var(--ink)]${dragOver ? ' is-dragover' : ''}`}
      onDragOver={onDragOver}
      onDragLeave={() => setDragOver(false)}
      onDrop={onDrop}
    >
      {dragOver && (
        <div className="capture-drop-overlay" aria-hidden="true">
          {COPY.captureDropImage}
        </div>
      )}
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
          onPaste={onPaste}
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
          title={COPY.captureImageHint}
          aria-label={COPY.captureInput}
          aria-autocomplete="list"
          aria-expanded={optionsOpen}
          className="w-full flex-1 resize-none bg-transparent text-[15.5px] leading-[1.75] text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]/65"
        />
        <div ref={mirrorRef} aria-hidden="true" className="capture-mirror">
          {value}
          {'\n'}
        </div>
        <CaptureImages images={images} processing={processing} onRemove={removeImage} />
        {imageError && (
          <p role="alert" className="mt-1 text-[11.5px] text-[var(--danger)]">
            {imageError}
          </p>
        )}
        {voiceHint && (
          <p role="status" className="mt-1 text-[11.5px] leading-snug text-[var(--ink-muted)]">
            {voiceHint}
          </p>
        )}
        {optionsOpen && (
          <ul
            role="listbox"
            aria-label={COPY.composerTagCompletion}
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
            title={COPY.captureTagTip}
            aria-label={COPY.composerAddTag}
          >
            <span className="font-medium text-[var(--accent)]" aria-hidden="true">
              #
            </span>
            <span aria-hidden="true">{COPY.composerAddTag.replace(/^#\s*/, '')}</span>
          </button>
          {voiceEnabled && (
            <button
              type="button"
              className={`composer-tool capture-voice${dictating ? ' is-active' : ''}`}
              title={COPY.captureVoiceHint}
              aria-label={COPY.captureVoiceButton}
              aria-pressed={dictating}
              onPointerDown={(e) => {
                e.preventDefault();
                e.currentTarget.setPointerCapture?.(e.pointerId);
                beginDictation();
              }}
              onPointerUp={endDictation}
              onPointerCancel={endDictation}
              onLostPointerCapture={endDictation}
              onContextMenu={(e) => e.preventDefault()}
            >
              <span aria-hidden="true">{dictating ? COPY.captureVoiceListening : COPY.captureVoiceButton}</span>
            </button>
          )}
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
