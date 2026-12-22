/** 批量自适应：失败减半，连续成功 RESTORE_AFTER 次恢复一档（v3.0 §6.3） */
import { DEFAULT_PULL_LIMIT, DEFAULT_PUSH_LIMIT, MAX_PULL_LIMIT, MAX_PUSH_LIMIT } from '@note/core';
import type { NoteStore } from './store.ts';

export const RESTORE_AFTER = 20;

export function halveLimit(store: NoteStore, kind: 'push' | 'pull'): void {
  const meta = store.getMeta();
  if (kind === 'push') {
    store.putMeta({ ...meta, pushLimit: Math.max(1, Math.floor(meta.pushLimit / 2)), pushStreak: 0 });
  } else {
    store.putMeta({ ...meta, pullLimit: Math.max(10, Math.floor(meta.pullLimit / 2)), pullStreak: 0 });
  }
}

export function rampUpLimit(store: NoteStore, kind: 'push' | 'pull', serverLimits?: { push: number; pull: number }): void {
  const meta = store.getMeta();
  const serverPushCap = Math.min(MAX_PUSH_LIMIT, serverLimits?.push ?? DEFAULT_PUSH_LIMIT);
  const serverPullCap = Math.min(DEFAULT_PULL_LIMIT, serverLimits?.pull ?? DEFAULT_PULL_LIMIT);
  if (kind === 'push') {
    let pushLimit = meta.pushLimit;
    const streak = meta.pushStreak + 1;
    if (streak >= RESTORE_AFTER && pushLimit < serverPushCap) {
      pushLimit += 1;
      store.putMeta({ ...meta, pushLimit, pushStreak: 0 });
    } else {
      store.putMeta({ ...meta, pushLimit: Math.min(pushLimit, serverPushCap), pushStreak: streak });
    }
  } else {
    let pullLimit = meta.pullLimit;
    const streak = meta.pullStreak + 1;
    if (streak >= RESTORE_AFTER && pullLimit < serverPullCap) {
      pullLimit = Math.min(serverPullCap, pullLimit + 25);
      store.putMeta({ ...meta, pullLimit, pullStreak: 0 });
    } else {
      store.putMeta({ ...meta, pullLimit: Math.min(pullLimit, MAX_PULL_LIMIT), pullStreak: streak });
    }
  }
}
