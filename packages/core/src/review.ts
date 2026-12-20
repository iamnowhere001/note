/** 每日回顾的确定性选卡（v3.0 §3.6 / ADR-0009）：同一用户、同一天、同一批候选 → 同一结果，不依赖随机数状态 */

export interface ReviewCandidate {
  id: string;
  createdAt: number;
}

export interface ReviewOptions {
  now: number;
  minAgeDays: number;
  count: number;
  /** 用户键（云端邮箱；本地模式为 local） */
  userId: string;
  /** 本地盐值：0 为默认；「换一批」时 +1（仅影响本机当天，不写回服务器） */
  salt: number;
  /** 本地日期 YYYY-MM-DD */
  date: string;
}

const FNV_OFFSET_64 = 0xcbf29ce484222325n;
const FNV_PRIME_64 = 0x100000001b3n;
const U64_MASK = 0xffffffffffffffffn;

/** 64 位 FNV-1a：按 UTF-16 码元的低/高字节参与哈希，跨平台确定（无 BigInt 以外的平台依赖） */
function fnv1a64(input: string): bigint {
  let hash = FNV_OFFSET_64;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    hash ^= BigInt(code & 0xff);
    hash = (hash * FNV_PRIME_64) & U64_MASK;
    hash ^= BigInt(code >> 8);
    hash = (hash * FNV_PRIME_64) & U64_MASK;
  }
  return hash;
}

/** 回顾哈希输入：salt=0 时严格为 `noteId:userId:date`，salt>0 追加 `:salt` */
export function reviewHashHex(noteId: string, userId: string, date: string, salt = 0): string {
  const base = `${noteId}:${userId}:${date}`;
  const input = salt > 0 ? `${base}:${salt}` : base;
  return fnv1a64(input).toString(16).padStart(16, '0');
}

export function selectDailyReview(candidates: ReviewCandidate[], opts: ReviewOptions): string[] {
  const cutoff = opts.now - opts.minAgeDays * 24 * 60 * 60 * 1000;
  const salt = Math.max(0, Math.trunc(opts.salt));
  const eligible = candidates.filter((c) => c.createdAt <= cutoff);
  const scored = eligible.map((c) => ({
    id: c.id,
    score: fnv1a64(salt > 0 ? `${c.id}:${opts.userId}:${opts.date}:${salt}` : `${c.id}:${opts.userId}:${opts.date}`),
    createdAt: c.createdAt,
  }));
  scored.sort((a, b) => {
    if (a.score !== b.score) return a.score < b.score ? -1 : 1;
    return a.createdAt - b.createdAt || a.id.localeCompare(b.id);
  });
  return scored.slice(0, Math.max(0, Math.trunc(opts.count))).map((c) => c.id);
}

/** 回顾节律（M7-02）：在确定性选卡上叠加「久未回顾加权 / 轻度间隔」，仍按日可复现、仍支持换一批 */
export interface ReviewRhythm {
  /** noteId → 已回顾的本地日期（YYYY-MM-DD）；只认严格早于当天的最大日期（当天的记录不影响当天选卡） */
  reviewedDates: Record<string, readonly string[]>;
  /** 轻度间隔天数（默认 3）：上次回顾距今不足该天数的卡片先让位，候选不足时再补位 */
  spacingDays?: number;
  /** 「久未回顾」饱和天数（默认 30）：距上次回顾（未回顾过则距创建）越久，加权越高 */
  recencyDays?: number;
  /** 加权占比 0..1（默认 0.5）；0 时与 selectDailyReview 的顺序完全一致 */
  weight?: number;
}

const RHYTHM_DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_SPACING_DAYS = 3;
const DEFAULT_RECENCY_DAYS = 30;
const DEFAULT_RHYTHM_WEIGHT = 0.5;

function parseDayNumber(date: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isFinite(t) ? Math.floor(t / RHYTHM_DAY_MS) : null;
}

/** 严格早于今天的最近一次回顾日期；当天或未来的记录不参与（保证同日复现） */
function lastReviewedBefore(dates: readonly string[] | undefined, today: string): string | null {
  if (!Array.isArray(dates)) return null;
  let best: string | null = null;
  for (const d of dates) {
    if (typeof d !== 'string' || parseDayNumber(d) === null || d >= today) continue;
    if (best === null || d > best) best = d;
  }
  return best;
}

interface RhythmScore {
  id: string;
  score: bigint;
  effective: number;
  createdAt: number;
  days: number;
  inSpacing: boolean;
}

export function selectRhythmicReview(
  candidates: ReviewCandidate[],
  opts: ReviewOptions,
  rhythm: ReviewRhythm,
): string[] {
  const spacingDays = Math.max(0, Math.trunc(rhythm.spacingDays ?? DEFAULT_SPACING_DAYS));
  const recencyDays = Math.max(1, Math.trunc(rhythm.recencyDays ?? DEFAULT_RECENCY_DAYS));
  const weightRaw = rhythm.weight ?? DEFAULT_RHYTHM_WEIGHT;
  const weight = Number.isFinite(weightRaw) ? Math.min(1, Math.max(0, weightRaw)) : DEFAULT_RHYTHM_WEIGHT;
  const cutoff = opts.now - opts.minAgeDays * RHYTHM_DAY_MS;
  const salt = Math.max(0, Math.trunc(opts.salt));
  const todayN = parseDayNumber(opts.date);
  const reviewed = rhythm.reviewedDates ?? {};

  const scored: RhythmScore[] = [];
  for (const c of candidates) {
    if (c.createdAt > cutoff) continue;
    const input = salt > 0 ? `${c.id}:${opts.userId}:${opts.date}:${salt}` : `${c.id}:${opts.userId}:${opts.date}`;
    const score = fnv1a64(input);
    const last = lastReviewedBefore(reviewed[c.id], opts.date);
    const lastN = last === null ? null : parseDayNumber(last);
    let days: number;
    if (lastN !== null && todayN !== null) {
      days = Math.max(0, todayN - lastN);
    } else {
      days = Math.max(0, Math.floor((opts.now - c.createdAt) / RHYTHM_DAY_MS));
    }
    const inSpacing = lastN !== null && spacingDays > 0 && days < spacingDays;
    const jitter = Number(score >> 11n) / 2 ** 53;
    const staleness = 1 - Math.min(1, days / recencyDays);
    const effective = weight === 0 ? jitter : (1 - weight) * jitter + weight * staleness;
    scored.push({ id: c.id, score, effective, createdAt: c.createdAt, days, inSpacing });
  }

  const byEffective = (a: RhythmScore, b: RhythmScore): number => {
    if (a.effective !== b.effective) return a.effective - b.effective;
    if (a.score !== b.score) return a.score < b.score ? -1 : 1;
    return a.createdAt - b.createdAt || a.id.localeCompare(b.id);
  };
  const primary = scored.filter((s) => !s.inSpacing).sort(byEffective);
  // 轻度间隔：间隔内的卡片先让位；候选不足时按「距上次回顾更久」优先补位，不让回顾变空
  const backup = scored
    .filter((s) => s.inSpacing)
    .sort((a, b) => b.days - a.days || byEffective(a, b));
  return [...primary, ...backup].slice(0, Math.max(0, Math.trunc(opts.count))).map((s) => s.id);
}
