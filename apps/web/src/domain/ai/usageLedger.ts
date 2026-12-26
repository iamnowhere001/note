/** 本机用量账本（M104-04）：每次真实请求（含调试桶）记 1 次；有服务商 usage 才累加 tokens，不估算。
 * 只存 localStorage（< 2KB），不上传、不进同步与备份；按月重置任务分布、按天保留最近 30 天。 */
import { defaultPrefStorage, createPrefChannel, type PrefStorage } from '../prefs/localPref.ts';
import { usageTotalTokens, type LlmDebugUsage } from './debugSession.ts';
import type { LlmTaskId } from './taskRegistry.ts';

export const LLM_USAGE_LEDGER_KEY = 'note.llm.usage.v1';
export const LLM_USAGE_DAY_WINDOW = 30;
export type LlmUsageBucket = LlmTaskId | 'debug';

export interface LlmUsageTally {
  runs: number;
  tokens: number;
  /** 服务商未返回 usage 的次数（只计次数，不估算 tokens） */
  missing: number;
}

export interface LlmUsageDay {
  runs: number;
  tokens: number;
}

export interface LlmUsageLedger {
  version: 1;
  /** 当前统计月份（YYYY-MM）；跨月读取时自动重置当月总数与任务分布，保留近 30 天明细 */
  month: string;
  total: LlmUsageTally;
  tasks: Partial<Record<LlmUsageBucket, LlmUsageTally>>;
  days: Record<string, LlmUsageDay>;
}

export interface LlmUsageRecordInput {
  taskId: LlmTaskId;
  /** 校样台调试运行记「调试」桶 */
  debug?: boolean;
  usage?: LlmDebugUsage;
}

const channel = createPrefChannel();

function pad2(value: number): string {
  return value < 10 ? `0${value}` : `${value}`;
}

export function usageMonthKey(now: number): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export function usageDayKey(now: number): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function emptyTally(): LlmUsageTally {
  return { runs: 0, tokens: 0, missing: 0 };
}

export function emptyUsageLedger(now: number): LlmUsageLedger {
  return { version: 1, month: usageMonthKey(now), total: emptyTally(), tasks: {}, days: {} };
}

function count(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
}

function pruneDays(days: Record<string, LlmUsageDay>, now: number): Record<string, LlmUsageDay> {
  const cutoff = new Date(now);
  cutoff.setHours(0, 0, 0, 0);
  cutoff.setDate(cutoff.getDate() - (LLM_USAGE_DAY_WINDOW - 1));
  const cutoffKey = usageDayKey(cutoff.getTime());
  const out: Record<string, LlmUsageDay> = {};
  for (const [key, value] of Object.entries(days)) {
    if (key >= cutoffKey) out[key] = value;
  }
  return out;
}

function serialize(ledger: LlmUsageLedger): unknown {
  const tally = (t: LlmUsageTally) => [t.runs, t.tokens, t.missing];
  const tasks: Record<string, number[]> = {};
  for (const [key, value] of Object.entries(ledger.tasks)) {
    if (value && value.runs > 0) tasks[key] = tally(value);
  }
  const days: Record<string, number[]> = {};
  for (const [key, value] of Object.entries(ledger.days)) {
    if (value.runs > 0) days[key] = [value.runs, value.tokens];
  }
  return { v: 1, m: ledger.month, t: tally(ledger.total), k: tasks, d: days };
}

function deserialize(raw: unknown): LlmUsageLedger | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  if (rec.v !== 1 || typeof rec.m !== 'string' || !/^\d{4}-\d{2}$/.test(rec.m)) return null;
  const readTally = (value: unknown): LlmUsageTally => {
    if (!Array.isArray(value)) return emptyTally();
    return { runs: count(value[0]), tokens: count(value[1]), missing: count(value[2]) };
  };
  const ledger: LlmUsageLedger = {
    version: 1,
    month: rec.m,
    total: readTally(rec.t),
    tasks: {},
    days: {},
  };
  if (rec.k && typeof rec.k === 'object' && !Array.isArray(rec.k)) {
    for (const [key, value] of Object.entries(rec.k as Record<string, unknown>)) {
      const tallyValue = readTally(value);
      if (tallyValue.runs > 0) ledger.tasks[key as LlmUsageBucket] = tallyValue;
    }
  }
  if (rec.d && typeof rec.d === 'object' && !Array.isArray(rec.d)) {
    for (const [key, value] of Object.entries(rec.d as Record<string, unknown>)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !Array.isArray(value)) continue;
      const runs = count(value[0]);
      if (runs > 0) ledger.days[key] = { runs, tokens: count(value[1]) };
    }
  }
  return ledger;
}

/** 读取账本：缺省、坏 JSON、损坏结构回退空账本；跨月时重置当月总数与任务分布并保留近 30 天明细 */
export function readUsageLedger(storage: PrefStorage | null = defaultPrefStorage(), now = Date.now()): LlmUsageLedger {
  const month = usageMonthKey(now);
  let ledger: LlmUsageLedger | null = null;
  if (storage) {
    try {
      const raw = storage.getItem(LLM_USAGE_LEDGER_KEY);
      ledger = raw ? deserialize(JSON.parse(raw) as unknown) : null;
    } catch {
      ledger = null;
    }
  }
  if (!ledger) return emptyUsageLedger(now);
  if (ledger.month !== month) {
    ledger = { ...emptyUsageLedger(now), days: ledger.days };
  }
  ledger.days = pruneDays(ledger.days, now);
  return ledger;
}

function bump(tally: LlmUsageTally, tokens: number | undefined): LlmUsageTally {
  return {
    runs: tally.runs + 1,
    tokens: tally.tokens + (tokens ?? 0),
    missing: tally.missing + (tokens === undefined ? 1 : 0),
  };
}

/** 记 1 次真实运行（含调试）；写入成功返回最新账本，存储异常时静默降级但仍通知订阅者 */
export function recordLlmUsage(
  entry: LlmUsageRecordInput,
  storage: PrefStorage | null = defaultPrefStorage(),
  now = Date.now(),
): LlmUsageLedger {
  const ledger = readUsageLedger(storage, now);
  const tokens = usageTotalTokens(entry.usage);
  const bucket: LlmUsageBucket = entry.debug ? 'debug' : entry.taskId;
  const dayKey = usageDayKey(now);
  const day = ledger.days[dayKey] ?? { runs: 0, tokens: 0 };
  const next: LlmUsageLedger = {
    ...ledger,
    total: bump(ledger.total, tokens),
    tasks: {
      ...ledger.tasks,
      [bucket]: bump(ledger.tasks[bucket] ?? emptyTally(), tokens),
    },
    days: {
      ...ledger.days,
      [dayKey]: { runs: day.runs + 1, tokens: day.tokens + (tokens ?? 0) },
    },
  };
  try {
    storage?.setItem?.(LLM_USAGE_LEDGER_KEY, JSON.stringify(serialize(next)));
  } catch {
    // 配额不足或存储不可用时只不落盘
  }
  channel.notify();
  return next;
}

export function resetUsageLedger(storage: PrefStorage | null = defaultPrefStorage(), now = Date.now()): LlmUsageLedger {
  const fresh = emptyUsageLedger(now);
  try {
    storage?.removeItem?.(LLM_USAGE_LEDGER_KEY);
  } catch {
    // 存储不可用时忽略
  }
  channel.notify();
  return fresh;
}

export function subscribeLlmUsage(listener: () => void): () => void {
  return channel.subscribe(listener);
}

/** 按任务分布（当月）：次数多的在前；同次数按 tokens、桶名稳定排序 */
export function usageTaskRows(ledger: LlmUsageLedger): Array<{ bucket: LlmUsageBucket; tally: LlmUsageTally }> {
  return (Object.entries(ledger.tasks) as Array<[LlmUsageBucket, LlmUsageTally]>)
    .filter(([, tally]) => tally.runs > 0)
    .sort((a, b) => b[1].runs - a[1].runs || b[1].tokens - a[1].tokens || a[0].localeCompare(b[0]))
    .map(([bucket, tally]) => ({ bucket, tally }));
}

/** 近 30 天按天明细（日期升序） */
export function usageDayRows(ledger: LlmUsageLedger): Array<{ date: string; runs: number; tokens: number }> {
  return Object.entries(ledger.days)
    .filter(([, day]) => day.runs > 0)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, day]) => ({ date, runs: day.runs, tokens: day.tokens }));
}