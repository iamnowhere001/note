/** 设置 › 智能顶部状态卡（M175-01）：一眼看清 AI 在哪一步 —— 未配置 / 已配置未开启 / 已就绪；
 * 就绪后给一次性试用引导；本月用量、自填单价估算与月提醒只读本机账本与偏好，不发任何网络请求。 */
import { useEffect, useState } from 'react';
import { AI_VISIBILITY_COPY, aiAlertText, aiCostText, aiMonthUsageText } from '../../design/aiVisibilityCopy.ts';
import { validateLlmConfig } from '../../domain/ai/llmConfig.ts';
import { summarizeUsage } from '../../domain/ai/usageSummary.ts';
import { readUsageLedger, subscribeLlmUsage, type LlmUsageLedger } from '../../domain/ai/usageLedger.ts';
import {
  readAiVisibilityPrefs,
  subscribeAiVisibilityPrefs,
  writeAiGuideDismissed,
  type AiVisibilityPrefs,
} from '../../domain/prefs/aiVisibilityPrefs.ts';
import { readLlmPrefs, subscribeLlmPrefs, type LlmPrefs } from '../../domain/prefs/llmPrefs.ts';
import { IconCheck, IconSparkles } from '../icons/Icon.tsx';

interface Props {
  /** 「去配置 / 去开启」：把 AI 配置区滚进视野 */
  onLocateConfig: () => void;
}

export function SettingsAiStatus({ onLocateConfig }: Props) {
  const [prefs, setPrefs] = useState<LlmPrefs>(readLlmPrefs);
  const [ledger, setLedger] = useState<LlmUsageLedger>(readUsageLedger);
  const [budget, setBudget] = useState<AiVisibilityPrefs>(readAiVisibilityPrefs);
  useEffect(() => subscribeLlmPrefs(() => setPrefs(readLlmPrefs())), []);
  useEffect(() => subscribeLlmUsage(() => setLedger(readUsageLedger())), []);
  useEffect(() => subscribeAiVisibilityPrefs(() => setBudget(readAiVisibilityPrefs())), []);

  const configured = validateLlmConfig(prefs.config).ok;
  const on = prefs.enabled && configured;
  const summary = summarizeUsage(ledger.total, budget);
  const costText = aiCostText(summary.costYuan);
  const stateText = on
    ? AI_VISIBILITY_COPY.stateOn
    : configured
      ? AI_VISIBILITY_COPY.stateOff
      : AI_VISIBILITY_COPY.stateUnconfigured;
  const stateClass = on ? 'is-on' : configured ? 'is-ready' : 'is-off';
  const desc = on
    ? aiMonthUsageText(summary.runs, summary.tokens)
    : configured
      ? AI_VISIBILITY_COPY.descOff
      : AI_VISIBILITY_COPY.descUnconfigured;
  const showGuide = on && !budget.guideDismissed;

  return (
    <section className="settings-group ai-status-group" aria-label={AI_VISIBILITY_COPY.statusCardLabel}>
      <div className="settings-card ai-status-card">
        <div className="ai-status-main">
          <span className="ai-status-mark" aria-hidden="true">
            <IconSparkles size={16} />
          </span>
          <div className="ai-status-copy">
            <div className="ai-status-title-row">
              <h3 className="ai-status-title">{AI_VISIBILITY_COPY.statusTitle}</h3>
              <span className={`ai-state ${stateClass}`}>{stateText}</span>
            </div>
            <p className="ai-status-desc">
              {desc}
              {on && costText ? ` · ${AI_VISIBILITY_COPY.costEstimatePrefix}${costText}` : ''}
            </p>
            {summary.alertHit && summary.alertThreshold !== null ? (
              <p className="ai-status-alert" role="status">
                {aiAlertText(summary.runs, summary.alertThreshold)}
              </p>
            ) : null}
          </div>
          {on ? null : (
            <button type="button" className="btn btn-line btn-sm ai-status-action" onClick={onLocateConfig}>
              {configured ? AI_VISIBILITY_COPY.actionEnable : AI_VISIBILITY_COPY.actionConfigure}
            </button>
          )}
        </div>
        {showGuide ? (
          <div className="ai-guide">
            <div className="ai-guide-copy">
              <b className="ai-guide-title">
                <IconCheck size={12} />
                {AI_VISIBILITY_COPY.guideTitle}
              </b>
              <p className="ai-guide-desc">{AI_VISIBILITY_COPY.guideDesc}</p>
            </div>
            <button
              type="button"
              className="btn btn-text btn-sm ai-guide-dismiss"
              onClick={() => writeAiGuideDismissed(true)}
            >
              {AI_VISIBILITY_COPY.guideDismiss}
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
