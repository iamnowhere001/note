/**
 * 时间胶囊可见性口径（M8-02 / ADR-0016）：全链路唯一判断在这里。
 * - unlockAt 为 null/缺省：普通卡片，始终可见。
 * - unlockAt <= now：已到解锁时间，按普通卡片显示。
 * - unlockAt > now：封存中，所有读取面（时间线/标签/搜索/回顾/统计/联想/冲突）不可见。
 */
export interface CapsuleLike {
  unlockAt?: number | null;
}

export function unlockAtOf(note: CapsuleLike): number | null {
  return note.unlockAt ?? null;
}

export function isUnlocked(note: CapsuleLike, now: number): boolean {
  const at = unlockAtOf(note);
  return at === null || at <= now;
}

export function isSealed(note: CapsuleLike, now: number): boolean {
  return !isUnlocked(note, now);
}

/** 解锁时间合并：仅一方改动取改动方；双方都改且不同取较晚（更不易提前泄露，null 视为无约束） */
export function mergeUnlockAt(base: number | null, remote: number | null, local: number | null): number | null {
  if (local === base) return remote;
  if (remote === base) return local;
  if (local === remote) return local;
  if (local === null) return remote;
  if (remote === null) return local;
  return Math.max(local, remote);
}
