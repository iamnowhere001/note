/** 设置 › 智能 ·「大模型试一试」校样台（M104-03）：任务 chips、三来源素材、对开校样（会发出去 / 模型回的）、
 * 调试记录（只在内存）与本次参数；运行走 runLlmTask(debug: true)，不读写正式缓存、不改动笔记。 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  LLM_PLAYGROUND_COPY as LG,
  llmClockText,
  llmDebugOutcomeText,
  llmDebugTokensText,
  llmElapsedText,
  llmPlaygroundCopyText,
  llmPromptSizeText,
  type LlmPlaygroundCopyPayload,
} from '../../design/llmPlaygroundCopy.ts';
import { LLM_TASK_DISPLAY } from '../../design/llmTaskCopy.ts';
import type { PlaygroundSource } from '../../domain/ai/playground.ts';
import { weeklyAnnotationPlainText } from '../../domain/ai/weeklyAnnotation.ts';
import { WEEKLY_PAGE_COPY } from '../../design/weeklyPageCopy.ts';
import { LLM_TASK_IDS, type LlmTaskId } from '../../domain/ai/taskRegistry.ts';
import type { NoteView } from '../../domain/notes/view.ts';
import { useLlmPlayground } from '../../hooks/useLlmPlayground.ts';
import { IconSync } from '../icons/Icon.tsx';
import { PlaygroundMaterialBlock, PlaygroundParamsPanel, PlaygroundResultSheet } from './LlmPlaygroundParts.tsx';
import { Segmented, SettingsGroup } from './SettingsPrimitives.tsx';

const SOURCE_OPTIONS: Array<{ value: PlaygroundSource; label: string }> = [
  { value: 'sample', label: LG.playSourceSample },
  { value: 'mine', label: LG.playSourceMine },
  { value: 'custom', label: LG.playSourceCustom },
];

/** 写剪贴板：优先 Clipboard API，非安全上下文或权限被拒时退回隐藏 textarea + execCommand */
async function writeClipboard(text: string): Promise<void> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
  } catch {
    // 退回下方 execCommand
  }
  if (typeof document === 'undefined') return;
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  try {
    document.execCommand('copy');
  } finally {
    area.remove();
  }
}

interface Props {
  notes?: readonly NoteView[];
  now?: number;
}

export function SettingsLlmPlayground({ notes = [], now = Date.now() }: Props) {
  const pg = useLlmPlayground(notes, now);
  const [expanded, setExpanded] = useState(false);
  const [paramsOpen, setParamsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    },
    [],
  );

  // 新结果出现时收起「已复制」，避免上一次的复制态串到下一次
  useEffect(() => {
    setCopied(false);
  }, [pg.run]);

  // Esc 只收临时状态（展开的提示词 / 本次参数），不关设置弹窗；用捕获阶段拦在设置窗口监听之前，
  // 这样运行后焦点落回 body 时也能收住
  useEffect(() => {
    if (!expanded && !paramsOpen) return;
    const onWindowKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      e.stopPropagation();
      setExpanded(false);
      setParamsOpen(false);
    };
    window.addEventListener('keydown', onWindowKeyDown, true);
    return () => window.removeEventListener('keydown', onWindowKeyDown, true);
  }, [expanded, paramsOpen]);

  const copyPayload = useMemo<LlmPlaygroundCopyPayload | null>(() => {
    const run = pg.run;
    if (!run || !run.result.ok || 'silence' in run.result) return null;
    if (run.taskId === 'map.insight') {
      const value = run.result.value;
      const names = Object.entries(value.names).flatMap(([id, to]) => {
        const from = run.input.map.regions.find((region) => region.id === id)?.name;
        return from ? [{ from, to }] : [];
      });
      return { kind: 'map', reading: value.reading ?? '', names, ...(value.next ? { next: value.next } : {}) };
    }
    if (run.taskId === 'annotation.weekly') {
      return { kind: 'annotation', text: weeklyAnnotationPlainText(run.result.value) };
    }
    if (run.taskId === 'weekly.page') {
      const v = run.result.value;
      return {
        kind: 'lines',
        lines: [`${WEEKLY_PAGE_COPY.keywordsPrefix}${v.keywords.join(' / ')}`, ...v.points.map((p, i) => `${i + 1}. ${p}`), `${WEEKLY_PAGE_COPY.questionPrefix}${v.question}`],
      };
    }
    if (run.taskId === 'doc.digest') return { kind: 'lines', lines: run.result.value.points };
    if (run.taskId === 'doc.qa') return { kind: 'annotation', text: run.result.value.answer };
    if (run.taskId === 'doc.polish') return { kind: 'annotation', text: run.result.value.text };
    if (run.taskId === 'related.pick') {
      const excerpts = new Map(run.input.candidates.map((c) => [c.id, c.excerpt]));
      return {
        kind: 'lines',
        lines: run.result.value.picks.map((pick) => `${excerpts.get(pick.id) ?? pick.id} — ${pick.reason}`),
      };
    }
    if (run.taskId === 'tag.suggest') {
      return { kind: 'annotation', text: run.result.value.tags.map((tag) => `#${tag}`).join(' ') };
    }
    return { kind: 'annotation', text: run.result.value.text };
  }, [pg.run]);

  const onCopy = () => {
    if (!copyPayload) return;
    void writeClipboard(llmPlaygroundCopyText(copyPayload));
    setCopied(true);
    if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopied(false), 2000);
  };

  const onCardKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape' && (expanded || paramsOpen)) {
      e.preventDefault();
      e.stopPropagation();
      setExpanded(false);
      setParamsOpen(false);
      return;
    }
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      if (e.nativeEvent.isComposing) return;
      e.preventDefault();
      if (!pg.canRun || pg.busy) return;
      void pg.invoke();
    }
  };

  const modelName = pg.prefs.config.model.trim();

  return (
    <SettingsGroup label={LG.playGroup} hint={LG.playGroupHint}>
      <div className="llm-play" onKeyDown={onCardKeyDown}>
        {!pg.configOk ? (
          <div className="llm-play-empty">
            <p className="llm-play-empty-text">{LG.playConfigMissing}</p>
            <button type="button" className="btn btn-text btn-sm" onClick={pg.focusConfig}>
              {LG.playGoConfig}
            </button>
          </div>
        ) : (
          <>
            {!pg.prefs.enabled ? (
              <div className="llm-play-offbar">
                <span className="llm-play-offbar-text">{LG.playSwitchOff}</span>
                <button type="button" className="llm-play-inline-action" onClick={pg.enable}>
                  {LG.playEnableNow}
                </button>
              </div>
            ) : null}
            <div className="llm-play-body">
              <div className="llm-play-chips" role="group" aria-label={LG.playTasksLabel}>
                {LLM_TASK_IDS.map((id: LlmTaskId) => {
                  const display = LLM_TASK_DISPLAY[id];
                  const active = pg.taskId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      className="llm-play-chip"
                      aria-pressed={active}
                      onClick={() => pg.setTaskId(id)}
                    >
                      {display.label}
                      {active ? <span className="llm-play-chip-tag">{display.layerLabel}</span> : null}
                    </button>
                  );
                })}
              </div>

              <div className="llm-play-controls">
                <Segmented
                  value={pg.source}
                  options={SOURCE_OPTIONS}
                  onChange={pg.setSource}
                  ariaLabel={LG.playSourceLabel}
                />
                <span className="llm-play-spacer" />
                <button
                  type="button"
                  className="btn btn-primary btn-sm llm-play-run"
                  disabled={!pg.canRun || pg.busy}
                  onClick={() => void pg.invoke()}
                >
                  {pg.busy ? <IconSync size={14} className="sync-spin" /> : null}
                  {pg.busy ? LG.playRunning : LG.playRun}
                  {!pg.busy ? <span className="kbd">⌘↵</span> : null}
                </button>
              </div>

              <PlaygroundMaterialBlock
                source={pg.source}
                sampleId={pg.sampleId}
                onSample={pg.setSampleId}
                customText={pg.customText}
                onCustomText={pg.setCustomText}
                mineNotes={pg.mineNotes}
                mineNoteId={pg.mineNoteId}
                onMineNote={pg.setMineNoteId}
                primaryText={pg.material?.primary.content ?? null}
                context={pg.context}
              />

              <div className="llm-play-proof">
                <div className="llm-play-sheet">
                  <div className="llm-play-sheet-head">
                    <span className="llm-play-kicker">{LG.playLeftTitle}</span>
                    <span className="llm-play-sheet-meta">{llmPromptSizeText(pg.promptChars)}</span>
                  </div>
                  <pre className={`llm-play-prompt${expanded ? ' is-open' : ''}`}>
                    <span className="llm-play-prompt-sys">{pg.prompt?.system ?? ''}</span>
                    {pg.prompt ? '\n\n' : ''}
                    <span className="llm-play-prompt-user">{pg.prompt?.user ?? ''}</span>
                  </pre>
                  <div className="llm-play-sheet-foot">
                    <span className="llm-play-kicker">{modelName}</span>
                    <button
                      type="button"
                      className="btn btn-text btn-sm llm-play-expand"
                      onClick={() => setExpanded((value) => !value)}
                    >
                      {expanded ? LG.playCollapse : LG.playExpand}
                    </button>
                  </div>
                </div>
                <PlaygroundResultSheet
                  taskId={pg.taskId}
                  run={pg.run}
                  busy={pg.busy}
                  copied={copied}
                  onRerun={() => void pg.rerun()}
                  onRetry={() => void pg.rerun()}
                  onCopy={onCopy}
                />
              </div>

              {pg.history.length > 0 ? (
                <div className="llm-play-history">
                  <span className="llm-play-history-k">{LG.playHistoryLabel}</span>
                  <ul className="llm-play-history-list">
                    {pg.history.map((record) => {
                      const tokens = llmDebugTokensText(record.totalTokens);
                      return (
                        <li key={record.id} className={`llm-play-history-item is-${record.outcome}`}>
                          <span className="llm-play-dot" aria-hidden="true" />
                          <span className="llm-play-history-time tabular">{llmClockText(record.at)}</span>
                          <span className="llm-play-history-task">{LLM_TASK_DISPLAY[record.taskId].label}</span>
                          <span className="llm-play-history-outcome">
                            {llmDebugOutcomeText(record.outcome, record.model)}
                          </span>
                          <span className="llm-play-history-meta tabular">{llmElapsedText(record.elapsedMs)}</span>
                          {tokens ? <span className="llm-play-history-meta tabular">{tokens}</span> : null}
                        </li>
                      );
                    })}
                  </ul>
                  <button
                    type="button"
                    className="btn btn-text btn-sm llm-play-history-clear"
                    onClick={pg.clearHistory}
                  >
                    {LG.playHistoryClear}
                  </button>
                </div>
              ) : null}

              <div className="llm-play-foot">
                <span className="llm-play-foot-hint">{LG.playFootHint}</span>
                <button
                  type="button"
                  className="llm-play-disclosure"
                  aria-expanded={paramsOpen}
                  aria-controls="llm-play-params"
                  onClick={() => setParamsOpen((value) => !value)}
                >
                  {paramsOpen ? LG.playParamsCollapse : LG.playParamsToggle}
                </button>
              </div>
              {paramsOpen ? <PlaygroundParamsPanel params={pg.params} onChange={pg.setParams} /> : null}
            </div>
          </>
        )}
      </div>
    </SettingsGroup>
  );
}