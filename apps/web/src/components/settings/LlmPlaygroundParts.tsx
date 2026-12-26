/** 校样台的展示分块（M104-03）：素材卡、右页「模型回的」与本次参数面板；状态与运行在 SettingsLlmPlayground */
import type { ReactNode } from 'react';
import {
  LLM_PLAYGROUND_COPY as LG,
  LLM_PLAY_CUSTOM_MAX,
  llmNoteExcerpt,
  llmPlayCustomCount,
  llmPlayLiveText,
  llmPlayMapContext,
  llmPlayPairContext,
  llmPlayStatusText,
  llmPlayWeekContext,
  llmTokensLine,
  type LlmPlayStatus,
} from '../../design/llmPlaygroundCopy.ts';
import { llmErrorText } from '../../design/llmCopy.ts';
import { LLM_TASK_DISPLAY } from '../../design/llmTaskCopy.ts';
import {
  PLAYGROUND_SAMPLES,
  type PlaygroundContext,
  type PlaygroundNote,
  type PlaygroundSampleId,
  type PlaygroundSource,
} from '../../domain/ai/playground.ts';
import type { LlmTaskId } from '../../domain/ai/taskRegistry.ts';
import { weeklyAnnotationPlainText } from '../../domain/ai/weeklyAnnotation.ts';
import type { PlaygroundParams, PlaygroundRun } from '../../hooks/useLlmPlayground.ts';
import { IconCheck, IconCopy, IconSpark } from '../icons/Icon.tsx';
import { Segmented, SelectField } from './SettingsPrimitives.tsx';

function ContextLine({ context }: { context: PlaygroundContext | null }) {
  if (!context) return null;
  return (
    <p className="llm-play-context">
      {context.kind === 'pair'
        ? llmPlayPairContext(context.pairText)
        : context.kind === 'week'
          ? llmPlayWeekContext(context.cards, context.snippets)
          : llmPlayMapContext(context.notes, context.regions)}
    </p>
  );
}

interface MaterialProps {
  source: PlaygroundSource;
  sampleId: PlaygroundSampleId;
  onSample: (id: PlaygroundSampleId) => void;
  customText: string;
  onCustomText: (text: string) => void;
  mineNotes: readonly PlaygroundNote[];
  mineNoteId: string;
  onMineNote: (id: string) => void;
  primaryText: string | null;
  context: PlaygroundContext | null;
}

export function PlaygroundMaterialBlock({
  source,
  sampleId,
  onSample,
  customText,
  onCustomText,
  mineNotes,
  mineNoteId,
  onMineNote,
  primaryText,
  context,
}: MaterialProps) {
  if (source === 'sample') {
    return (
      <div className="llm-play-sample">
        <div className="llm-play-sample-head">
          <span className="llm-play-kicker">{LG.playSampleKicker}</span>
          <div className="llm-play-sample-tabs" role="group" aria-label={LG.playSampleTabsLabel}>
            {PLAYGROUND_SAMPLES.map((sample) => (
              <button
                key={sample.id}
                type="button"
                className="llm-play-sample-tab"
                aria-pressed={sample.id === sampleId}
                onClick={() => onSample(sample.id)}
              >
                {sample.label}
              </button>
            ))}
          </div>
        </div>
        <p className="llm-play-sample-text">{primaryText}</p>
        <ContextLine context={context} />
      </div>
    );
  }

  if (source === 'custom') {
    return (
      <div className="llm-play-sample">
        <div className="llm-play-sample-head">
          <label className="llm-play-kicker" htmlFor="llm-play-custom">
            {LG.playCustomLabel}
          </label>
          <span className="llm-play-count tabular">{llmPlayCustomCount(customText.length)}</span>
        </div>
        <textarea
          id="llm-play-custom"
          className="field llm-play-textarea"
          rows={2}
          maxLength={LLM_PLAY_CUSTOM_MAX}
          value={customText}
          placeholder={LG.playCustomPlaceholder}
          aria-label={LG.playCustomLabel}
          onChange={(e) => onCustomText(e.target.value)}
        />
        <ContextLine context={context} />
      </div>
    );
  }

  if (mineNotes.length === 0) {
    return <p className="llm-play-guide">{LG.playMineEmpty}</p>;
  }

  return (
    <div className="llm-play-sample">
      <div className="llm-play-sample-head">
        <span className="llm-play-kicker">{LG.playMineLabel}</span>
      </div>
      <SelectField value={mineNoteId} onChange={onMineNote} ariaLabel={LG.playMineSelectLabel} size="sm">
        {mineNotes.map((note) => (
          <option key={note.id} value={note.id}>
            {llmNoteExcerpt(note.content, 30)}
          </option>
        ))}
      </SelectField>
      <p className="llm-play-sample-text">{primaryText}</p>
      <ContextLine context={context} />
    </div>
  );
}

interface ResultProps {
  taskId: LlmTaskId;
  run: PlaygroundRun | null;
  busy: boolean;
  copied: boolean;
  onRerun: () => void;
  onRetry: () => void;
  onCopy: () => void;
}

function CopyButton({ copied, onCopy }: { copied: boolean; onCopy: () => void }) {
  return (
    <button type="button" className="btn btn-text btn-sm" onClick={onCopy}>
      {copied ? <IconCheck size={13} /> : <IconCopy size={13} />}
      {copied ? LG.playCopied : LG.playCopy}
    </button>
  );
}

export function PlaygroundResultSheet({ taskId, run, busy, copied, onRerun, onRetry, onCopy }: ResultProps) {
  const status: LlmPlayStatus = busy
    ? 'running'
    : run
      ? run.result.ok
        ? 'silence' in run.result
          ? 'silence'
          : 'ok'
        : 'error'
      : 'idle';
  const elapsedMs = run?.result.meta.elapsedMs ?? 0;

  let body: ReactNode;
  let actions: ReactNode = null;
  let tokensLine: string | null = null;

  if (busy) {
    body = (
      <div className="llm-play-skeleton" aria-hidden="true">
        <span />
        <span />
      </div>
    );
  } else if (!run) {
    body = <p className="llm-play-idle">{LG.playIdle}</p>;
  } else if (!run.result.ok) {
    body = (
      <p className="llm-play-error" role="alert">
        {llmErrorText(run.result.code)}
      </p>
    );
    actions = (
      <button type="button" className="btn btn-line btn-sm" onClick={onRetry}>
        {LG.playRetry}
      </button>
    );
  } else if ('silence' in run.result) {
    body = <p className="llm-play-silence">{taskId === 'map.insight' ? LG.playSilenceMap : LG.playSilenceAnnotation}</p>;
    actions = (
      <button type="button" className="btn btn-line btn-sm" onClick={onRerun}>
        {LG.playRerun}
      </button>
    );
  } else if (run.taskId === 'map.insight') {
    const value = run.result.value;
    const nameRows = Object.entries(value.names).flatMap(([id, to]) => {
      const from = run.input.map.regions.find((region) => region.id === id)?.name;
      return from ? [{ id, from, to }] : [];
    });
    tokensLine = llmTokensLine(run.result.meta.usage);
    body = (
      <div className="llm-play-result">
        <span className="llm-play-badge">
          <IconSpark size={11} />
          {LG.playBadgeMap}
        </span>
        {value.reading ? <blockquote className="llm-play-annot">{value.reading}</blockquote> : null}
        {nameRows.length > 0 ? (
          <div className="llm-play-mapnames">
            <span className="llm-play-mapnames-label">{LG.playMapNamesLabel}</span>
            <ul className="llm-play-mapnames-list">
              {nameRows.map((row) => (
                <li key={row.id} className="llm-play-mapname">
                  <span className="llm-play-mapname-from">{row.from}</span>
                  <span className="llm-play-mapname-arrow" aria-hidden="true">
                    →
                  </span>
                  <span className="llm-play-mapname-to">{row.to}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    );
    actions = (
      <>
        <button type="button" className="btn btn-line btn-sm" onClick={onRerun}>
          {LG.playRerun}
        </button>
        <CopyButton copied={copied} onCopy={onCopy} />
      </>
    );
  } else if (run.taskId === 'doc.digest') {
    tokensLine = llmTokensLine(run.result.meta.usage);
    body = (
      <div className="llm-play-result">
        <span className="llm-play-badge">
          <IconSpark size={11} />
          {LLM_TASK_DISPLAY['doc.digest'].label}
        </span>
        <ol className="llm-play-points">
          {run.result.value.points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ol>
      </div>
    );
    actions = (
      <>
        <button type="button" className="btn btn-line btn-sm" onClick={onRerun}>
          {LG.playRerun}
        </button>
        <CopyButton copied={copied} onCopy={onCopy} />
      </>
    );
  } else {
    let annotationText: string;
    let badge: string = LG.playBadgeAnnotation;
    if (run.taskId === 'annotation.weekly') annotationText = weeklyAnnotationPlainText(run.result.value);
    else if (run.taskId === 'doc.qa') {
      annotationText = run.result.value.answer;
      badge = LLM_TASK_DISPLAY['doc.qa'].label;
    } else if (run.taskId === 'doc.polish') {
      annotationText = run.result.value.text;
      badge = LLM_TASK_DISPLAY['doc.polish'].label;
    } else if (run.taskId === 'related.pick') {
      const excerpts = new Map(run.input.candidates.map((c) => [c.id, c.excerpt]));
      annotationText = run.result.value.picks.map((pick) => `${pick.reason}（${excerpts.get(pick.id) ?? pick.id}）`).join('\n');
      badge = LLM_TASK_DISPLAY['related.pick'].label;
    } else if (run.taskId === 'tag.suggest') {
      annotationText = run.result.value.tags.map((tag) => `#${tag}`).join(' ');
      badge = LLM_TASK_DISPLAY['tag.suggest'].label;
    } else annotationText = run.result.value.text;
    tokensLine = llmTokensLine(run.result.meta.usage);
    body = (
      <div className="llm-play-result">
        <span className="llm-play-badge">
          <IconSpark size={11} />
          {badge}
        </span>
        <blockquote className="llm-play-annot">{annotationText}</blockquote>
      </div>
    );
    actions = (
      <>
        <button type="button" className="btn btn-line btn-sm" onClick={onRerun}>
          {LG.playRerun}
        </button>
        <CopyButton copied={copied} onCopy={onCopy} />
      </>
    );
  }

  return (
    <div className="llm-play-sheet">
      <div className="llm-play-sheet-head">
        <span className="llm-play-kicker">{LG.playRightTitle}</span>
        <span className={`llm-play-sheet-meta${status === 'ok' ? ' is-ok' : ''}`}>
          {llmPlayStatusText(status, elapsedMs)}
        </span>
      </div>
      <div className="llm-play-sheet-body">{body}</div>
      {actions ? <div className="llm-play-result-actions">{actions}</div> : null}
      <div className="llm-play-sheet-foot">
        {tokensLine ? <span className="llm-play-meta-strip">{tokensLine}</span> : null}
      </div>
      <span className="sr-only" aria-live="polite">
        {status === 'ok' ? llmPlayLiveText(elapsedMs) : ''}
      </span>
    </div>
  );
}

const THINKING_OPTIONS: Array<{ value: PlaygroundParams['thinking']; label: string }> = [
  { value: 'follow', label: LG.playParamFollow },
  { value: 'on', label: LG.playParamOn },
  { value: 'off', label: LG.playParamOff },
];

interface ParamsProps {
  params: PlaygroundParams;
  onChange: (patch: Partial<PlaygroundParams>) => void;
}

export function PlaygroundParamsPanel({ params, onChange }: ParamsProps) {
  return (
    <div className="llm-play-params" id="llm-play-params">
      <div className="llm-play-param">
        <label className="llm-play-param-label" htmlFor="llm-play-temp">
          {LG.playParamTempLabel}
        </label>
        <input
          id="llm-play-temp"
          type="number"
          min={0}
          max={2}
          step={0.1}
          inputMode="decimal"
          className="field llm-play-param-input"
          value={params.temperature}
          placeholder={LG.playParamTempPlaceholder}
          onChange={(e) => onChange({ temperature: e.target.value })}
        />
      </div>
      <div className="llm-play-param">
        <label className="llm-play-param-label" htmlFor="llm-play-max">
          {LG.playParamMaxLabel}
        </label>
        <input
          id="llm-play-max"
          type="number"
          min={1}
          step={1}
          inputMode="numeric"
          className="field llm-play-param-input"
          value={params.maxTokens}
          placeholder={LG.playParamMaxPlaceholder}
          onChange={(e) => onChange({ maxTokens: e.target.value })}
        />
      </div>
      <div className="llm-play-param">
        <span className="llm-play-param-label">{LG.playParamThinkingLabel}</span>
        <Segmented
          value={params.thinking}
          options={THINKING_OPTIONS}
          onChange={(value) => onChange({ thinking: value })}
          ariaLabel={LG.playParamThinkingLabel}
        />
      </div>
      <p className="llm-play-param-note">{LG.playParamsNote}</p>
    </div>
  );
}