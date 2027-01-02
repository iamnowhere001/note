/** AI 可见性本机偏好（M175-01）：单价估算、月用量提醒线与一次性试用引导标记。
 * 只存这台设备的 localStorage，不上传、不进同步与备份；任何一项都可留空（= 不启用）。 */
import { createPrefChannel, defaultPrefStorage, type PrefStorage } from './localPref.ts';

export const AI_PRICE_KEY = 'note.ai.pricePerMillion.v1';
export const AI_ALERT_KEY = 'note.ai.monthlyRunsAlert.v1';
export const AI_GUIDE_KEY = 'note.ai.guideDismissed.v1';

/** 单价上限（元 / 百万 tokens）：防止误输入天文数字导致展示溢出 */
export const AI_PRICE_MAX = 10000;
/** 月提醒线上限（次） */
export const AI_ALERT_MAX = 100000;

export interface AiVisibilityPrefs {
  /** 自填单价（元 / 百万 tokens）；null = 未填，不估算 */
  pricePerMillion: number | null;
  /** 月用量提醒线（本月请求次数）；null = 未设 */
  monthlyRunsAlert: number | null;
  /** 配置开启后的试用引导是否已点「知道了」 */
  guideDismissed: boolean;
}

const channel = createPrefChannel();

function readRaw(key: string, storage: PrefStorage | null): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function readPositiveNumber(key: string, storage: PrefStorage | null, max: number): number | null {
  const raw = readRaw(key, storage);
  if (raw === null || raw.trim() === '') return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.min(max, value);
}

export function readAiVisibilityPrefs(storage: PrefStorage | null = defaultPrefStorage()): AiVisibilityPrefs {
  return {
    pricePerMillion: readPositiveNumber(AI_PRICE_KEY, storage, AI_PRICE_MAX),
    monthlyRunsAlert: (() => {
      const value = readPositiveNumber(AI_ALERT_KEY, storage, AI_ALERT_MAX);
      return value === null ? null : Math.max(1, Math.floor(value));
    })(),
    guideDismissed: readRaw(AI_GUIDE_KEY, storage) === 'on',
  };
}

function writeRaw(key: string, value: string | null, storage: PrefStorage | null): void {
  try {
    if (value === null) storage?.removeItem?.(key);
    else storage?.setItem?.(key, value);
  } catch {
    /* 存储不可用时静默降级：偏好只影响展示 */
  }
  channel.notify();
}

export function writeAiPricePerMillion(value: number | null, storage: PrefStorage | null = defaultPrefStorage()): void {
  const clean = value !== null && Number.isFinite(value) && value > 0 ? Math.min(AI_PRICE_MAX, value) : null;
  writeRaw(AI_PRICE_KEY, clean === null ? null : String(clean), storage);
}

export function writeAiMonthlyRunsAlert(
  value: number | null,
  storage: PrefStorage | null = defaultPrefStorage(),
): void {
  const clean =
    value !== null && Number.isFinite(value) && value > 0 ? Math.min(AI_ALERT_MAX, Math.floor(value)) : null;
  writeRaw(AI_ALERT_KEY, clean === null ? null : String(clean), storage);
}

export function writeAiGuideDismissed(dismissed: boolean, storage: PrefStorage | null = defaultPrefStorage()): void {
  writeRaw(AI_GUIDE_KEY, dismissed ? 'on' : null, storage);
}

export function subscribeAiVisibilityPrefs(listener: () => void): () => void {
  return channel.subscribe(listener);
}
