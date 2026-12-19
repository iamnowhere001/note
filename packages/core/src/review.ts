/** 每日回顾的确定性选卡（v3.0 §3.6）：同一用户、同一天、同一批候选 → 同一结果，不依赖随机数状态 */

export interface ReviewCandidate {
  id: string;
  createdAt: number;
}

export interface ReviewOptions {
  now: number;
  minAgeDays: number;
  count: number;
  /** 本地随机盐（不同设备可不同，保证多设备不强迫一致） */
  salt: string;
  /** 本地日期 YYYY-MM-DD */
  date: string;
}

function fnv1a32(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function selectDailyReview(candidates: ReviewCandidate[], opts: ReviewOptions): string[] {
  const cutoff = opts.now - opts.minAgeDays * 24 * 60 * 60 * 1000;
  const eligible = candidates.filter((c) => c.createdAt <= cutoff);
  const scored = eligible.map((c) => ({
    id: c.id,
    score: fnv1a32(`${opts.salt}|${opts.date}|${c.id}`),
    createdAt: c.createdAt,
  }));
  scored.sort((a, b) => a.score - b.score || a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  return scored.slice(0, Math.max(0, opts.count)).map((c) => c.id);
}
