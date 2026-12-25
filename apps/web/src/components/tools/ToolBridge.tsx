/** 思维工具的「回到你的笔记」+「写一条笔记」：复用九讲的桥接算法与本机草稿，标签改为 `#思维工具/<板块>`。 */
import { useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { COPY, learnBridgeCount, learnBridgeMore, toolsWriteHint } from '../../design/copy.ts';
import { bridgeSnippet, countBridgeMatches, pickBridgeNotes, splitHighlights } from '../../domain/learn/bridge.ts';
import { readLessonDraft, saveLessonDraft } from '../../domain/learn/progress.ts';
import type { NoteView } from '../../domain/notes/view.ts';
import { formatMonthDayTime } from '../../domain/notes/view.ts';
import { IconChevron } from '../icons/Icon.tsx';

interface Props {
  draftKey: string;
  keywords: readonly string[];
  profile: string;
  tag: string;
  notes: NoteView[];
  now: number;
  onLocate: (id: string) => void;
  onCreate: (content: string) => void;
  onGoHome: () => void;
}

export function ToolBridge({ draftKey, keywords, profile, tag, notes, now, onLocate, onCreate, onGoHome }: Props) {
  const hits = useMemo(() => pickBridgeNotes(notes, keywords, 3, profile), [notes, keywords, profile]);
  const totalMatches = useMemo(() => countBridgeMatches(notes, keywords, profile), [notes, keywords, profile]);
  const [draft, setDraft] = useState(() => readLessonDraft(draftKey));
  const [writeState, setWriteState] = useState<'idle' | 'done' | 'failed'>('idle');
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const inputId = `tool-write-${draftKey}`;

  const commit = () => {
    const text = draft.trim();
    if (!text) return;
    try {
      onCreate(`${text}\n\n#${tag}`);
      setDraft('');
      saveLessonDraft(draftKey, '');
      setWriteState('done');
    } catch {
      setWriteState('failed');
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    commit();
  };

  const onInputKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || (!event.metaKey && !event.ctrlKey) || event.nativeEvent.isComposing) return;
    event.preventDefault();
    commit();
  };

  const focusWrite = () => {
    inputRef.current?.focus();
    inputRef.current?.scrollIntoView({ block: 'center' });
  };

  return (
    <>
      <section className="learn-bridge" aria-labelledby="tool-bridge-title">
        <div className="learn-bridge-head">
          <div>
            <h2 id="tool-bridge-title">{COPY.learnBridgeTitle}</h2>
            <p className="learn-bridge-sub">{COPY.toolsBridgeSub}</p>
          </div>
          {totalMatches > 0 && <span className="learn-bridge-count tabular">{learnBridgeCount(totalMatches)}</span>}
        </div>
        {hits.length === 0 ? (
          <div className="learn-bridge-empty">
            <p>{COPY.learnBridgeEmpty}</p>
            <button type="button" className="btn-text btn-sm" onClick={focusWrite}>
              {COPY.learnBridgeEmptyAction}
            </button>
          </div>
        ) : (
          <>
            <ul className="learn-bridge-list">
              {hits.map((hit) => {
                const snippet = bridgeSnippet(hit.note.content, hit.matched, 112);
                return (
                  <li key={hit.note.id}>
                    <button type="button" className="learn-bridge-item" onClick={() => onLocate(hit.note.id)}>
                      <span className="learn-bridge-meta">
                        <span className="tabular">{formatMonthDayTime(hit.note.createdAt, now)}</span>
                        <span className="learn-bridge-hits">{hit.matched.slice(0, 3).join(' · ') || COPY.learnBridgeRelated}</span>
                      </span>
                      <span className="learn-bridge-snippet">
                        {splitHighlights(snippet, hit.matched).map((segment, index) =>
                          segment.hit ? (
                            <mark key={index} className="learn-mark">
                              {segment.text}
                            </mark>
                          ) : (
                            <span key={index}>{segment.text}</span>
                          ),
                        )}
                      </span>
                      <IconChevron size={14} className="learn-bridge-chevron" />
                    </button>
                  </li>
                );
              })}
            </ul>
            {totalMatches > hits.length && <p className="learn-bridge-more">{learnBridgeMore(totalMatches, hits.length)}</p>}
          </>
        )}
      </section>

      <section className="learn-write" aria-labelledby="tool-write-title">
        <h2 id="tool-write-title">{COPY.learnWriteTitle}</h2>
        <p className="learn-write-prompt">{COPY.toolsWritePrompt}</p>
        <form onSubmit={submit}>
          <label htmlFor={inputId} className="sr-only">
            {COPY.learnWriteTitle}
          </label>
          <textarea
            id={inputId}
            ref={inputRef}
            className="field learn-write-input"
            rows={3}
            value={draft}
            placeholder={COPY.learnWritePlaceholder}
            onChange={(event) => {
              const value = event.target.value;
              setDraft(value);
              saveLessonDraft(draftKey, value);
              if (writeState !== 'idle') setWriteState('idle');
            }}
            onKeyDown={onInputKeyDown}
          />
          <div className="learn-write-bar">
            <span className="learn-write-hint">{toolsWriteHint(tag)}</span>
            <button type="submit" className="btn btn-primary btn-sm" disabled={draft.trim().length === 0}>
              {COPY.learnWriteSubmit}
            </button>
          </div>
          {writeState !== 'idle' && (
            <p className={`learn-write-status${writeState === 'failed' ? ' is-failed' : ''}`} role="status" aria-live="polite">
              {writeState === 'done' ? COPY.learnWriteDone : COPY.learnWriteFailed}
              {writeState === 'done' && (
                <button type="button" className="btn-text btn-sm" onClick={onGoHome}>
                  {COPY.learnWriteView}
                </button>
              )}
            </p>
          )}
        </form>
      </section>
    </>
  );
}