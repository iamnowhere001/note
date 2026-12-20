import { describe, expect, it } from 'vitest';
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
});
