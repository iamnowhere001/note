/** 设置 › 智能 · AI 缓存与用量（M104-04）：本机大模型缓存分类型统计 / 清除 + 本月本机用量账本与重置 */
import { useEffect, useState } from 'react';
import {
  LLM_CONTROL_COPY,
  LLM_CACHE_CATEGORY_COPY,
  llmCacheClearLabel,
  llmCacheSubtitle,
  llmUsageBigText,
  llmUsageDistributionText,
  llmUsageMissingText,
  LLM_FEATURE_COPY,
} from '../../design/llmControlCopy.ts';
import {
  LLM_CACHE_CATEGORIES,
  LLM_CACHE_CATEGORY_TASK,
  clearAllLlmCacheStats,
  clearLlmCacheCategory,
  readLlmCacheStats,
  type LlmCacheCategory,
  type LlmCacheStats,
} from '../../domain/ai/cacheAdmin.ts';
import { readLlmTaskFlags, subscribeLlmTaskFlags, type LlmTaskFlagMap } from '../../domain/ai/taskFlags.ts';
import {
  readUsageLedger,
  resetUsageLedger,
  subscribeLlmUsage,
  usageTaskRows,
  type LlmUsageLedger,
} from '../../domain/ai/usageLedger.ts';
import { SettingsAiBudget } from './SettingsAiBudget.tsx';
import { SettingsGroup, SettingsRow } from './SettingsPrimitives.tsx';

function closedTaskName(category: LlmCacheCategory): string {
  const taskId = LLM_CACHE_CATEGORY_TASK[category];
  return taskId ? LLM_FEATURE_COPY[taskId].name : LLM_CACHE_CATEGORY_COPY[category];
}

export function SettingsLlmCacheUsage() {
  const [stats, setStats] = useState<LlmCacheStats>(readLlmCacheStats);
  const [ledger, setLedger] = useState<LlmUsageLedger>(readUsageLedger);
  const [flags, setFlags] = useState<LlmTaskFlagMap>(readLlmTaskFlags);
  const [cacheFeedback, setCacheFeedback] = useState<string | null>(null);
  const [usageFeedback, setUsageFeedback] = useState<string | null>(null);

  useEffect(() => subscribeLlmTaskFlags(() => setFlags(readLlmTaskFlags())), []);
  useEffect(() => subscribeLlmUsage(() => setLedger(readUsageLedger())), []);

  const refreshStats = () => setStats(readLlmCacheStats());

  const onClearAll = () => {
    const removed = clearAllLlmCacheStats();
    refreshStats();
    setCacheFeedback(removed > 0 ? LLM_CONTROL_COPY.cacheClearedAll(removed) : LLM_CONTROL_COPY.cacheClearedNone);
  };

  const onClearCategory = (category: LlmCacheCategory) => {
    const removed = clearLlmCacheCategory(category);
    refreshStats();
    const label = LLM_CACHE_CATEGORY_COPY[category];
    setCacheFeedback(
      removed > 0 ? LLM_CONTROL_COPY.cacheClearedCategory(label, removed) : LLM_CONTROL_COPY.cacheClearedNone,
    );
  };

  const onResetUsage = () => {
    setLedger(resetUsageLedger());
    setUsageFeedback(LLM_CONTROL_COPY.usageResetDone);
  };

  const visibleCategories = LLM_CACHE_CATEGORIES.filter((category) => {
    const stat = stats.byType[category];
    if (stat.count > 0) return true;
    if (category === 'legacy') return false;
    const taskId = LLM_CACHE_CATEGORY_TASK[category];
    return taskId !== null && flags[taskId] === false && stats.total > 0;
  });

  const rows = usageTaskRows(ledger);
  const distribution = llmUsageDistributionText(rows.map(({ bucket, tally }) => ({ bucket, runs: tally.runs })));
  const bigText = llmUsageBigText(ledger.total.runs, ledger.total.tokens, ledger.total.missing);
  const missingText = llmUsageMissingText(ledger.total.missing, ledger.total.runs);
  const hasUsage = ledger.total.runs > 0;

  return (
    <SettingsGroup label={LLM_CONTROL_COPY.cacheGroup} footnote={LLM_CONTROL_COPY.usageFoot}>
      <SettingsRow
        className="llm-cache-head"
        title={LLM_CONTROL_COPY.cacheTitle}
        desc={llmCacheSubtitle(stats.total, stats.bytes)}
      >
        <button type="button" className="btn btn-line btn-sm" disabled={stats.total === 0} onClick={onClearAll}>
          {LLM_CONTROL_COPY.cacheClearAll}
        </button>
      </SettingsRow>

      <div className="llm-cache-body">
        {stats.total === 0 ? (
          <p className="llm-cache-empty">{LLM_CONTROL_COPY.cacheEmpty}</p>
        ) : (
          <div className="llm-cache-chips">
            {visibleCategories.map((category) => {
              const stat = stats.byType[category];
              const taskId = LLM_CACHE_CATEGORY_TASK[category];
              const off = taskId !== null && flags[taskId] === false;
              const label = LLM_CACHE_CATEGORY_COPY[category];
              return (
                <span key={category} className={`llm-cache-chip${off ? ' is-off' : ''}`}>
                  <span className="llm-cache-chip-label">{label}</span>
                  <b className="llm-cache-chip-count">{stat.count}</b>
                  {off ? (
                    <span className="llm-cache-chip-off" title={closedTaskName(category)}>
                      {LLM_CONTROL_COPY.featureClosedTag}
                    </span>
                  ) : null}
                  {stat.count > 0 ? (
                    <button
                      type="button"
                      className="llm-cache-chip-clear"
                      aria-label={llmCacheClearLabel(label)}
                      onClick={() => onClearCategory(category)}
                    >
                      {LLM_CONTROL_COPY.cacheClear}
                    </button>
                  ) : null}
                </span>
              );
            })}
          </div>
        )}
        {cacheFeedback ? (
          <p className="llm-cache-feedback" role="status" aria-live="polite">
            {cacheFeedback}
          </p>
        ) : null}
      </div>

      <SettingsRow
        className="llm-usage-row"
        title={
          <span className="llm-usage-title">
            <span>{LLM_CONTROL_COPY.usageTitle}</span>
            <span className="llm-usage-badge">{LLM_CONTROL_COPY.usageBadge}</span>
          </span>
        }
        desc={
          <div className="llm-usage-body">
            <div className="llm-usage-line">
              <span className="llm-usage-big">{bigText}</span>
              {distribution ? <span className="llm-usage-split">{distribution}</span> : null}
            </div>
            {missingText ? <p className="llm-usage-missing">{missingText}</p> : null}
            {!hasUsage ? <p className="llm-usage-empty">{LLM_CONTROL_COPY.usageEmpty}</p> : null}
            {usageFeedback ? (
              <p className="llm-usage-feedback" role="status" aria-live="polite">
                {usageFeedback}
              </p>
            ) : null}
          </div>
        }
      >
        <button type="button" className="btn btn-text btn-sm" disabled={!hasUsage} onClick={onResetUsage}>
          {LLM_CONTROL_COPY.usageReset}
        </button>
      </SettingsRow>

      <SettingsAiBudget total={ledger.total} />
    </SettingsGroup>
  );
}
