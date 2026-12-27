/**
 * 标签建议面板（M104-09）：卡片「…」→「建议标签」打开。
 * - 首次发送每台设备先出预览（发送对象 + 笔记与已有标签字数），确认后请求；不写缓存。
 * - 模型只回 1–3 个已有标签 chip；点 chip 才走既有批量加标签通道（带整批撤销），绝不自动打标签。
 * - 全屏弹层 + Esc / 点遮罩关闭；按需 lazy 加载（首屏不带它）。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { COPY } from '../../design/copy.ts';
import { llmErrorText, llmProviderPreset } from '../../design/llmCopy.ts';
import { TAG_SUGGEST_COPY as TS } from '../../design/tagSuggestCopy.ts';
import { requestTagSuggest } from '../../api/llm.ts';
import {
  buildTagSuggestPrompt,
  isTagSuggestEligible,
  markTagSuggestNoticeSeen,
  suggestableTags,
  tagSuggestNoticeSeen,
  tagSuggestSendSummary,
  type TagSuggestInput,
  type TagSuggestValue,
} from '../../domain/ai/tagSuggest.ts';
import type { LlmConfig } from '../../domain/ai/llmConfig.ts';
import type { LlmErrorCode } from '../../design/llmCopy.ts';
import type { NoteView } from '../../domain/notes/view.ts';
import { splitCardTags } from '../../domain/notes/view.ts';
import { readActiveLlmConfig } from '../../domain/prefs/llmPrefs.ts';
import { IconCheck, IconClose, IconSpark, IconTag } from '../icons/Icon.tsx';

type Phase = 'preview' | 'busy' | 'stopped' | 'ok' | 'error' | 'silence' | 'empty';

interface Props {
  note: NoteView;
  allTags: readonly string[];
  onAddTag: (name: string) => void;
  onClose: () => void;
}

export default function TagSuggestPanel({ note, allTags, onAddTag, onClose }: Props) {
  // 打开时冻结输入：点 chip 加标签会改笔记与标签集，但这次建议的身份不变，不重复请求、不清已加标记
  const [input] = useState<TagSuggestInput>(() => ({ noteId: note.id, content: note.content, tags: allTags }));
  const [phase, setPhase] = useState<Phase>('busy');
  const [value, setValue] = useState<TagSuggestValue | null>(null);
  const [notice, setNotice] = useState<LlmConfig | null>(null);
  const [error, setError] = useState<LlmErrorCode | null>(null);
  const [added, setAdded] = useState<readonly string[]>([]);
  const seq = useRef(0);

  const run = useCallback(
    async (config: LlmConfig) => {
      const id = ++seq.current;
      setPhase('busy');
      setError(null);
      const res = await requestTagSuggest(config, input);
      if (id !== seq.current) return;
      if (res.status === 'ok') {
        setValue(res.annotation);
        setPhase('ok');
      } else if (res.status === 'silence') {
        setPhase('silence');
      } else {
        setError(res.code);
        setPhase('error');
      }
    },
    [input],
  );

  useEffect(() => {
    const config = readActiveLlmConfig();
    if (!config || !isTagSuggestEligible(input)) {
      setPhase('empty');
      return;
    }
    if (!tagSuggestNoticeSeen()) {
      setNotice(config);
      setPhase('preview');
      return;
    }
    void run(config);
  }, [input, run]);

  useEffect(
    () => () => {
      seq.current += 1;
    },
    [],
  );

  // Esc 始终能关：点过 chip 后焦点会落到禁用按钮/文档上，bubble 不到遮罩，用 window 捕获兜底
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const stop = () => {
    if (phase !== 'busy') return;
    seq.current += 1;
    setPhase('stopped');
  };

  const confirm = () => {
    if (!notice) return;
    markTagSuggestNoticeSeen();
    setNotice(null);
    void run(notice);
  };

  const retry = () => {
    const config = readActiveLlmConfig();
    if (config) void run(config);
  };

  const add = (name: string) => {
    if (added.includes(name)) return;
    onAddTag(name);
    setAdded((prev) => [...prev, name]);
  };

  const excerpt = splitCardTags(note.content).body.replace(/\s+/g, ' ').trim().slice(0, 64);
  const summary = tagSuggestSendSummary(input);
  const available = suggestableTags(input.content, input.tags);
  const message = phase === 'error' ? (error === 'invalid_output' || !error ? TS.error : llmErrorText(error)) : TS.silence;

  return (
    <div
      className="tag-suggest-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="tag-suggest-panel pop-in" role="dialog" aria-modal="true" aria-label={TS.dialogLabel}>
        <header className="tag-suggest-head">
          <h3 className="tag-suggest-title">
            <IconTag size={14} />
            {TS.dialogLabel}
          </h3>
          <button type="button" className="tag-suggest-close" aria-label={TS.close} onClick={onClose} autoFocus>
            <IconClose size={14} />
          </button>
        </header>
        {excerpt.length > 0 && <p className="tag-suggest-excerpt">{excerpt}</p>}

        {phase === 'preview' && notice && (
          <div className="tag-suggest-preview">
            <p className="tag-suggest-preview-title">
              {TS.previewTitle(llmProviderPreset(notice.provider).label, notice.model)}
            </p>
            <p className="tag-suggest-preview-body">{TS.previewBody(summary.tags, summary.chars)}</p>
            <div className="tag-suggest-actions">
              <button type="button" className="btn btn-primary btn-sm" onClick={confirm}>
                {TS.previewSend}
              </button>
              <button type="button" className="btn btn-line btn-sm" onClick={onClose}>
                {TS.previewCancel}
              </button>
            </div>
          </div>
        )}

        {phase === 'busy' && (
          <p className="tag-suggest-status" role="status">
            {TS.busy}
            <button type="button" className="btn btn-text btn-sm" onClick={stop}>
              {COPY.llmStop}
            </button>
          </p>
        )}

        {phase === 'empty' && (
          <p className="tag-suggest-status" role="status">
            {available.length === 0 ? TS.empty : TS.error}
          </p>
        )}

        {(phase === 'error' || phase === 'silence' || phase === 'stopped') && (
          <div className="tag-suggest-fallback" role="status" aria-live="polite">
            <p className="tag-suggest-status">{phase === 'stopped' ? COPY.llmStopped : message}</p>
            <div className="tag-suggest-actions">
              <button type="button" className="btn btn-line btn-sm" onClick={retry}>
                {TS.retry}
              </button>
            </div>
          </div>
        )}

        {phase === 'ok' && value && (
          <>
            <p className="tag-suggest-hint">{TS.hint}</p>
            <div className="tag-suggest-chips" role="group" aria-label={TS.dialogLabel}>
              {value.tags.map((name) => {
                const on = added.includes(name);
                return (
                  <button
                    key={name}
                    type="button"
                    className={`tag-suggest-chip${on ? ' is-added' : ''}`}
                    disabled={on}
                    title={on ? TS.added : `#${name}`}
                    onClick={() => add(name)}
                  >
                    {on ? <IconCheck size={12} /> : <span className="tag-suggest-hash">#</span>}
                    {name}
                    {on && <span className="tag-suggest-chip-note">{TS.added}</span>}
                  </button>
                );
              })}
            </div>
            <p className="tag-suggest-model">
              <IconSpark size={11} />
              {value.model ?? TS.modelUnknown}
            </p>
          </>
        )}

        {(phase === 'preview' || phase === 'ok' || phase === 'error' || phase === 'silence' || phase === 'stopped') && (
          <details className="tag-suggest-sent">
            <summary>{TS.sentToggle}</summary>
            <pre className="tag-suggest-sent-body">{buildTagSuggestPrompt(input).user}</pre>
          </details>
        )}
      </div>
    </div>
  );
}
