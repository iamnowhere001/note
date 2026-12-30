import { describe, expect, it } from 'vitest';
import type { PrefStorage } from '../prefs/localPref.ts';
import {
  bumpDeskSalt,
  DESK_ENABLED_KEY,
  DESK_HIDDEN_KEY,
  hideDeskToday,
  isDeskHidden,
  readDeskEnabled,
  readDeskSalt,
  subscribeDeskEnabled,
  writeDeskEnabled,
} from './deskNotePrefs.ts';

function fakeStorage(): PrefStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

const throwingStorage: PrefStorage = {
  getItem: () => {
    throw new Error('denied');
  },
  setItem: () => {
    throw new Error('denied');
  },
};

describe('桌边旧笺本机偏好（M173-05）', () => {
  it('开关默认开；写 off / on 落盘为 note.desk.enabled 并通知订阅者；存储不可用时回退默认', () => {
    const storage = fakeStorage();
    expect(readDeskEnabled(storage)).toBe(true);
    expect(readDeskEnabled(null)).toBe(true);
    expect(readDeskEnabled(throwingStorage)).toBe(true);

    let calls = 0;
    const off = subscribeDeskEnabled(() => {
      calls += 1;
    });
    writeDeskEnabled(false, storage);
    expect(storage.data.get(DESK_ENABLED_KEY)).toBe('off');
    expect(readDeskEnabled(storage)).toBe(false);
    expect(calls).toBe(1);
    writeDeskEnabled(true, storage);
    expect(storage.data.get(DESK_ENABLED_KEY)).toBe('on');
    expect(readDeskEnabled(storage)).toBe(true);
    expect(calls).toBe(2);
    off();
    writeDeskEnabled(false, storage);
    expect(calls).toBe(2);
    // 存储写失败不抛错，观察者仍被通知
    let threw = false;
    try {
      writeDeskEnabled(false, throwingStorage);
    } catch {
      threw = true;
    }
    expect(threw).toBe(false);
  });

  it('当天盐值从 0 起每次 +1，按日期分开存；坏值或存储不可用读回 0', () => {
    const storage = fakeStorage();
    expect(readDeskSalt('2026-12-30', storage)).toBe(0);
    expect(bumpDeskSalt('2026-12-30', storage)).toBe(1);
    expect(bumpDeskSalt('2026-12-30', storage)).toBe(2);
    expect(readDeskSalt('2026-12-30', storage)).toBe(2);
    expect(readDeskSalt('2026-12-31', storage)).toBe(0);
    storage.data.set('note.desk.salt.2026-12-31', 'oops');
    expect(readDeskSalt('2026-12-31', storage)).toBe(0);
    expect(readDeskSalt('2026-12-30', throwingStorage)).toBe(0);
    expect(bumpDeskSalt('2026-12-30', throwingStorage)).toBe(1);
  });

  it('收起只认当天：次日自动重新出现；存储不可用不报错', () => {
    const storage = fakeStorage();
    expect(isDeskHidden('2026-12-30', storage)).toBe(false);
    hideDeskToday('2026-12-30', storage);
    expect(storage.data.get(DESK_HIDDEN_KEY)).toBe('2026-12-30');
    expect(isDeskHidden('2026-12-30', storage)).toBe(true);
    expect(isDeskHidden('2026-12-31', storage)).toBe(false);
    expect(isDeskHidden('2026-12-30', null)).toBe(false);
    expect(isDeskHidden('2026-12-30', throwingStorage)).toBe(false);
    let threw = false;
    try {
      hideDeskToday('2026-12-30', throwingStorage);
    } catch {
      threw = true;
    }
    expect(threw).toBe(false);
  });
});
