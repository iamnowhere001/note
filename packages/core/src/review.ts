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
