/** 思维工具首页检索：搜索框 + 结果列表（只检索目录元数据，ADR-0056）。 */
import type { KeyboardEvent, RefObject } from 'react';
import { COPY, learnMinutes, toolsSearchCount } from '../../design/copy.ts';
import { splitHighlights } from '../../domain/learn/bridge.ts';
import type { ToolSearchHit } from '../../domain/tools/search.ts';
import type { ToolRef } from '../../domain/tools/types.ts';
import { IconCheck, IconChevron, IconClose, IconSearch } from '../icons/Icon.tsx';

interface BoxProps {
  value: string;
  onChange: (value: string) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  inputRef: RefObject<HTMLInputElement | null>;
}

export function ToolsSearchBox({ value, onChange, onKeyDown, inputRef }: BoxProps) {
  return (
    <div className="tools-search" role="search">
      <IconSearch size={14} className="tools-search-icon" />
      <input
        ref={inputRef}
        type="search"
        className="tools-search-input"
        value={value}
        placeholder={COPY.toolsSearchPlaceholder}
        aria-label={COPY.toolsSearchLabel}
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="go"
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
      />
      {value.length > 0 ? (
        <button
          type="button"
          className="tools-search-clear"
          aria-label={COPY.toolsSearchClear}
          title={COPY.toolsSearchClear}
          onClick={() => {
            onChange('');
            inputRef.current?.focus();
          }}
        >
          <IconClose size={12} />
        </button>
      ) : null}
    </div>
  );
}

function refLabel(ref: ToolRef): string {
  if (ref.kind === 'preface') return COPY.toolsPrefaceTag;
  if (ref.kind === 'epilogue') return COPY.toolsEpilogueTag;
  return String(ref.no ?? 0).padStart(3, '0');
}

function Highlight({ text, terms }: { text: string; terms: readonly string[] }) {
  return (
    <>
      {splitHighlights(text, terms).map((seg, index) =>
        seg.hit ? (
          <mark key={index} className="tools-search-mark">
            {seg.text}
          </mark>
        ) : (
          <span key={index}>{seg.text}</span>
        ),
      )}
    </>
  );
}

interface ResultsProps {
  hits: readonly ToolSearchHit[];
  read: readonly string[];
  onOpenTool: (id: string) => void;
  onClear: () => void;
}

export function ToolsSearchResults({ hits, read, onOpenTool, onClear }: ResultsProps) {
  if (hits.length === 0) {
    return (
      <div className="tools-search-empty" role="status">
        <p>{COPY.toolsSearchEmpty}</p>
        <button type="button" className="btn btn-line btn-sm" onClick={onClear}>
          {COPY.toolsSearchClear}
        </button>
      </div>
    );
  }
  return (
    <section className="tools-search-results" aria-label={COPY.toolsSearchResultsLabel}>
      <p className="tools-search-count tabular" role="status" aria-live="polite">
        {toolsSearchCount(hits.length)}
      </p>
      <ul className="tools-search-list">
        {hits.map(({ ref, terms }) => {
          const isRead = read.includes(ref.id);
          const kind = ref.kind === 'tool' ? '' : ` is-${ref.kind}`;
          return (
            <li key={ref.id} className="tools-search-item">
              <a
                href={`#/learn/${encodeURIComponent(ref.id)}`}
                className="tools-search-link"
                onClick={(event) => {
                  event.preventDefault();
                  onOpenTool(ref.id);
                }}
              >
                <span className={`tools-search-no tabular${kind}`}>{refLabel(ref)}</span>
                <span className="tools-search-main">
                  <span className="tools-search-title">
                    <Highlight text={ref.title} terms={terms} />
                  </span>
                  <span className="tools-search-meta">
                    <span className="tools-search-where">
                      {ref.sectionOrdinal} {ref.sectionName}
                    </span>
                    <span aria-hidden="true">·</span>
                    {isRead ? (
                      <span className="tools-search-read">
                        <IconCheck size={12} />
                        <span className="sr-only">{COPY.learnReadDone}</span>
                      </span>
                    ) : (
                      <span>{learnMinutes(ref.minutes)}</span>
                    )}
                  </span>
                </span>
                <IconChevron size={12} className="tools-search-arrow" />
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}