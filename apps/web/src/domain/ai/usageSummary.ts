/** 本月 AI 用量摘要与估算（M175-01）：纯函数，只做「tokens ÷ 1,000,000 × 自填单价」的算术；不内置价格表、不联网。 */
import { AI_ALERT_MAX, AI_PRICE_MAX, type AiVisibilityPrefs } from '../prefs/aiVisibilityPrefs.ts';

export interface UsageTallyInput {
  runs: number;
  tokens: number;
  missing: number;
}

export interface UsageSummary {
  runs: number;
  tokens: number;
  missing: number;
  /** 生效的单价（元 / 百万 tokens）；未填时为 null */
  pricePerMillion: number | null;
  /** 本月估算花费（元）；未填单价或没有 token 数据时为 null */
  costYuan: number | null;
  /** 生效的月提醒线（次）；未设时为 null */
  alertThreshold: number | null;
  /** 本月请求次数达到或超过提醒线 */
  alertHit: boolean;
}

/** 单价输入：空串 / 0 / 负数 / 非数字 → null（不估算）；超过上限按上限计 */
export function parsePriceInput(raw: string): number | null {
  const text = raw.replace(/[,\s]/g, '').trim();
  if (text === '') return null;
  const value = Number(text);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.min(AI_PRICE_MAX, value);
}

/** 月提醒线输入：只收正整数（向下取整）；空串 / 0 / 非数字 → null（不提醒）；超过上限按上限计 */
export function parseAlertInput(raw: string): number | null {
  const text = raw.replace(/[,\s]/g, '').trim();
  if (text === '') return null;
  const value = Number(text);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.min(AI_ALERT_MAX, Math.floor(value));
}

function nonNegativeInt(value: number): number {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

/** 汇总本月用量：次数与 tokens 来自本机账本，估算金额与提醒只看用户自填的单价 / 提醒线 */
export function summarizeUsage(
  tally: UsageTallyInput,
  prefs: Pick<AiVisibilityPrefs, 'pricePerMillion' | 'monthlyRunsAlert'>,
): UsageSummary {
  const runs = nonNegativeInt(tally.runs);
  const tokens = nonNegativeInt(tally.tokens);
  const missing = nonNegativeInt(tally.missing);
  const price =
    prefs.pricePerMillion !== null && Number.isFinite(prefs.pricePerMillion) && prefs.pricePerMillion > 0
      ? Math.min(AI_PRICE_MAX, prefs.pricePerMillion)
      : null;
  const alertThreshold =
    prefs.monthlyRunsAlert !== null && Number.isFinite(prefs.monthlyRunsAlert) && prefs.monthlyRunsAlert > 0
      ? Math.min(AI_ALERT_MAX, Math.floor(prefs.monthlyRunsAlert))
      : null;
  const costYuan = price !== null && tokens > 0 ? (tokens / 1_000_000) * price : null;
  return {
    runs,
    tokens,
    missing,
    pricePerMillion: price,
    costYuan,
    alertThreshold,
    alertHit: alertThreshold !== null && runs >= alertThreshold,
  };
}
