import { afterEach, describe, expect, it, vi } from 'vitest';
import { markExported, readLastExportAt, readLastExportInfo } from './exportStamp.ts';

function fakeStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('上次导出记录', () => {
  it('记录时间、文件名与字节数，并能读回旧格式（只有时间戳）', () => {
    vi.stubGlobal('localStorage', fakeStorage());
    expect(readLastExportInfo()).toBeNull();
    expect(readLastExportAt()).toBeNull();

    markExported(1000, { filename: 'note-backup-2026-12-23.zip', bytes: 2048 });
    expect(readLastExportAt()).toBe(1000);
    expect(readLastExportInfo()).toEqual({ at: 1000, filename: 'note-backup-2026-12-23.zip', bytes: 2048 });

    localStorage.setItem('note.lastExportAt', '2000');
    localStorage.removeItem('note.lastExportInfo');
    expect(readLastExportInfo()).toEqual({ at: 2000, filename: null, bytes: null });
  });

  it('时间戳与文件信息不一致、损坏或非法值时不带病展示', () => {
    vi.stubGlobal('localStorage', fakeStorage());
    markExported(1000, { filename: 'a.zip', bytes: 10 });
    localStorage.setItem('note.lastExportAt', '3000');
    expect(readLastExportInfo()).toEqual({ at: 3000, filename: null, bytes: null });

    localStorage.setItem('note.lastExportInfo', 'not json');
    expect(readLastExportInfo()).toEqual({ at: 3000, filename: null, bytes: null });

    localStorage.setItem('note.lastExportAt', 'bad');
    expect(readLastExportAt()).toBeNull();
    expect(readLastExportInfo()).toBeNull();
  });

  it('不带文件信息再次导出会清掉旧的文件名，避免展示过期文件', () => {
    vi.stubGlobal('localStorage', fakeStorage());
    markExported(1000, { filename: 'a.zip', bytes: 10 });
    markExported(2000);
    expect(readLastExportInfo()).toEqual({ at: 2000, filename: null, bytes: null });
  });
});
