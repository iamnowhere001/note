import { describe, expect, it, vi } from 'vitest';
import { dictationAvailable, readVoiceEnabled, startSystemDictation, stopSystemDictation, writeVoiceEnabled, type VoiceStorage } from './dictation.ts';

function memStorage(initial: Record<string, string> = {}): VoiceStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

describe('语音便签的偏好与系统听写桥（M7-06）', () => {
  it('语音便签默认开启；关闭后写回可读；存储不可用/坏值时回退开启', () => {
    const s = memStorage();
    expect(readVoiceEnabled(s)).toBe(true);
    writeVoiceEnabled(false, s);
    expect(readVoiceEnabled(s)).toBe(false);
    writeVoiceEnabled(true, s);
    expect(readVoiceEnabled(s)).toBe(true);
    expect(readVoiceEnabled(memStorage({ 'note.capture.voice': 'garbage' }))).toBe(true);
    const broken: VoiceStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(readVoiceEnabled(broken)).toBe(true);
    expect(() => writeVoiceEnabled(false, broken)).not.toThrow();
  });

  it('Web 环境没有系统听写桥：可用性为 false，启动/结束都安静返回，不抛错', async () => {
    expect(dictationAvailable()).toBe(false);
    await expect(startSystemDictation()).resolves.toEqual({ ok: false, started: false });
    await expect(stopSystemDictation()).resolves.toBeUndefined();
  });

  it('只有 macOS 桌面端提供语音便签入口：Windows 标记下即使有 Tauri 桥也不可用', () => {
    vi.stubGlobal('window', { __TAURI_INTERNALS__: { invoke: () => Promise.resolve('started') } });
    vi.stubGlobal('document', { documentElement: { dataset: { platform: 'windows' } } });
    expect(dictationAvailable()).toBe(false);
    vi.stubGlobal('document', { documentElement: { dataset: { platform: 'macos' } } });
    expect(dictationAvailable()).toBe(true);
    vi.unstubAllGlobals();
  });
});
