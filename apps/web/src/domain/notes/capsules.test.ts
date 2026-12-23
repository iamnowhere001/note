import { describe, expect, it } from 'vitest';
import { capsuleClock, formatUnlockDate, minCapsuleDate, parseLocalDate, resolveCapsuleUnlockAt, sealedNotes, visibleNotes } from './capsules.ts';

describe('时间胶囊日期换算与可见性（M8-02）', () => {
  const now = new Date(2026, 11, 20, 15, 30, 0).getTime();

  it('本地日期解析为当天零点；非法日期返回 null', () => {
    expect(parseLocalDate('2027-01-01')).toBe(new Date(2027, 0, 1, 0, 0, 0, 0).getTime());
    expect(parseLocalDate('2027-02-30')).toBeNull();
    expect(parseLocalDate('2027-1-1')).toBeNull();
    expect(parseLocalDate('')).toBeNull();
    expect(minCapsuleDate(now)).toBe('2026-12-21');
    expect(formatUnlockDate(new Date(2027, 0, 1).getTime())).toBe('2027年1月1日');
  });

  it('必须选择今天之后的本地零点：今天/过去不接受，明天接受', () => {
    expect(resolveCapsuleUnlockAt('', now)).toEqual({ ok: false, reason: 'missing' });
    expect(resolveCapsuleUnlockAt('2026-12-20', now)).toEqual({ ok: false, reason: 'past' });
    expect(resolveCapsuleUnlockAt('2026-12-19', now)).toEqual({ ok: false, reason: 'past' });
    expect(resolveCapsuleUnlockAt('2026-12-21', now)).toEqual({ ok: true, unlockAt: new Date(2026, 11, 21, 0, 0, 0, 0).getTime() });
  });

  it('visibleNotes / sealedNotes 按时间切分', () => {
    const notes = [{ id: 'plain' }, { id: 'due', unlockAt: now }, { id: 'sealed', unlockAt: now + 1 }];
    expect(visibleNotes(notes, now).map((n) => n.id)).toEqual(['plain', 'due']);
    expect(sealedNotes(notes, now).map((n) => n.id)).toEqual(['sealed']);
  });

  it('capsuleClock 在分钟滴答间保持稳定，跨过解锁时刻才改变', () => {
    const notes = [
      { id: 'plain' },
      { id: 'due', unlockAt: now - 1000 },
      { id: 'later', unlockAt: now + 60_000 },
      { id: 'last', unlockAt: now + 120_000 },
    ];
    const t1 = capsuleClock(notes, now);
    const t2 = capsuleClock(notes, now + 30_000);
    expect(t1).toBe(t2);
    expect(visibleNotes(notes, t1).map((n) => n.id)).toEqual(visibleNotes(notes, now).map((n) => n.id));
    expect(sealedNotes(notes, t1).map((n) => n.id)).toEqual(sealedNotes(notes, now).map((n) => n.id));
    const t3 = capsuleClock(notes, now + 60_000);
    expect(t3).not.toBe(t1);
    expect(visibleNotes(notes, t3).map((n) => n.id)).toEqual(['plain', 'due', 'later']);
    const onlyPlain = [{ id: 'only', unlockAt: null }];
    expect(capsuleClock(onlyPlain, now)).toBe(0);
  });
});
