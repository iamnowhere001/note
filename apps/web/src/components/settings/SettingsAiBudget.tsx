/** 设置 › 智能 · 花费估算与月提醒（M175-01）：自填单价（元 / 百万 tokens）与月提醒线只存本机；
 * 估算只在有单价且有 tokens 时给出；提醒只在达到 / 超过提醒线时出一行字，不阻断、不联网。 */
import { useEffect, useState } from 'react';
import { AI_VISIBILITY_COPY, aiAlertText, aiCostText } from '../../design/aiVisibilityCopy.ts';
import { parseAlertInput, parsePriceInput, summarizeUsage } from '../../domain/ai/usageSummary.ts';
import type { LlmUsageTally } from '../../domain/ai/usageLedger.ts';
import {
  readAiVisibilityPrefs,
  subscribeAiVisibilityPrefs,
  writeAiMonthlyRunsAlert,
  writeAiPricePerMillion,
  type AiVisibilityPrefs,
} from '../../domain/prefs/aiVisibilityPrefs.ts';
import { SettingsRow } from './SettingsPrimitives.tsx';

interface Props {
  /** 本月用量（取自 SettingsLlmCacheUsage 的账本，保持同一份数据） */
  total: LlmUsageTally;
}

function initialText(value: number | null): string {
  return value === null ? '' : String(value);
}

export function SettingsAiBudget({ total }: Props) {
  const [budget, setBudget] = useState<AiVisibilityPrefs>(readAiVisibilityPrefs);
  const [priceText, setPriceText] = useState(() => initialText(budget.pricePerMillion));
  const [alertText, setAlertText] = useState(() => initialText(budget.monthlyRunsAlert));
  useEffect(() => subscribeAiVisibilityPrefs(() => setBudget(readAiVisibilityPrefs())), []);

  const onPrice = (raw: string) => {
    setPriceText(raw);
    writeAiPricePerMillion(parsePriceInput(raw));
  };
  const onAlert = (raw: string) => {
    setAlertText(raw);
    writeAiMonthlyRunsAlert(parseAlertInput(raw));
  };

  const summary = summarizeUsage(total, budget);
  const costText = aiCostText(summary.costYuan);
  const estimateText =
    summary.pricePerMillion === null
      ? AI_VISIBILITY_COPY.budgetNoPrice
      : costText === null
        ? AI_VISIBILITY_COPY.budgetNoTokens
        : `${AI_VISIBILITY_COPY.costEstimatePrefix}${costText}`;
  const alertLine =
    summary.alertThreshold === null
      ? null
      : summary.alertHit
        ? aiAlertText(summary.runs, summary.alertThreshold)
        : AI_VISIBILITY_COPY.budgetAlertBelow(summary.runs, summary.alertThreshold);

  return (
    <SettingsRow
      className="ai-budget-row"
      stack
      title={AI_VISIBILITY_COPY.budgetTitle}
      desc={
        <div className="ai-budget">
          <p className="ai-budget-hint">{AI_VISIBILITY_COPY.budgetDesc}</p>
          <div className="ai-budget-fields">
            <label className="ai-budget-field">
              <span className="ai-budget-label">{AI_VISIBILITY_COPY.priceLabel}</span>
              <input
                type="text"
                className="field ai-budget-input"
                inputMode="decimal"
                autoComplete="off"
                aria-label={AI_VISIBILITY_COPY.priceLabel}
                placeholder={AI_VISIBILITY_COPY.pricePlaceholder}
                value={priceText}
                onChange={(e) => onPrice(e.target.value)}
              />
            </label>
            <label className="ai-budget-field">
              <span className="ai-budget-label">{AI_VISIBILITY_COPY.alertLabel}</span>
              <input
                type="text"
                className="field ai-budget-input"
                inputMode="numeric"
                autoComplete="off"
                aria-label={AI_VISIBILITY_COPY.alertLabel}
                placeholder={AI_VISIBILITY_COPY.alertPlaceholder}
                value={alertText}
                onChange={(e) => onAlert(e.target.value)}
              />
            </label>
          </div>
          <p className="ai-budget-summary">
            <span className="ai-budget-estimate">{estimateText}</span>
            {alertLine ? (
              <span className={`ai-budget-alert${summary.alertHit ? ' is-hit' : ''}`} role="status">
                {alertLine}
              </span>
            ) : null}
          </p>
        </div>
      }
    />
  );
}
