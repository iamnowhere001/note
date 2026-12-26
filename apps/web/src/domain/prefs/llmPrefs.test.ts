import { describe, expect, it, vi } from 'vitest';
import {
  clearLlmConfig,
  readActiveLlmConfig,
  readLlmConfig,
  readLlmEnabled,
  readLlmPrefs,
  readLlmTestStatus,
  subscribeLlmPrefs,
  writeLlmConfig,
  writeLlmEnabled,
  writeLlmTestStatus,
  type LlmStorage,
} from './llmPrefs.ts';

function memStorage(initial: Record<string, string> = {}): LlmStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

const VALID = {
  provider: 'deepseek' as const,
  baseUrl: 'https://api.deepseek.com',
  model: 'deepseek-flash',
  apiKey: 'test-key',
};

describe('大模型配置设备本地存储：默认关闭、可读回、异常安全（ADR-0032）', () => {
  it('默认关闭且预填 DeepSeek 地址与模型，API Key 为空', () => {
    const s = memStorage();
    expect(readLlmEnabled(s)).toBe(false);
    expect(readLlmConfig(s)).toEqual({ provider: 'deepseek', baseUrl: 'https://api.deepseek.com', model: 'deepseek-flash', apiKey: '' });
    expect(readActiveLlmConfig(s)).toBeNull();
    expect(readLlmEnabled(memStorage({ 'note.llm.enabled': 'whatever' }))).toBe(false);
  });

  it('写入配置与开关后可读回；开启但配置不完整时闸门仍返回 null', () => {
    const s = memStorage();
    writeLlmConfig(VALID, s);
    writeLlmEnabled(true, s);
    expect(s.data.get('note.llm.enabled')).toBe('on');
    expect(s.data.get('note.llm.provider')).toBe('deepseek');
    expect(s.data.get('note.llm.apiKey')).toBe('test-key');
    expect(readLlmEnabled(s)).toBe(true);
    expect(readLlmConfig(s)).toEqual(VALID);
    expect(readActiveLlmConfig(s)).toEqual(VALID);
    expect(readLlmPrefs(s)).toEqual({ enabled: true, config: VALID });

    writeLlmConfig({ ...VALID, apiKey: '' }, s);
    expect(readActiveLlmConfig(s)).toBeNull();
  });

  it('关闭开关后闸门返回 null；清除配置会删掉全部键并关闭', () => {
    const s = memStorage();
    writeLlmConfig(VALID, s);
    writeLlmEnabled(true, s);
    writeLlmEnabled(false, s);
    expect(readActiveLlmConfig(s)).toBeNull();
    clearLlmConfig(s);
    expect([...s.data.keys()]).toEqual([]);
    expect(readLlmEnabled(s)).toBe(false);
    expect(readLlmConfig(s).provider).toBe('deepseek');
  });

  it('存储异常不抛出：读回默认关闭与默认配置，写入忽略；变更会通知订阅者', () => {
    const broken: LlmStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    expect(readLlmEnabled(broken)).toBe(false);
    expect(readLlmConfig(broken).provider).toBe('deepseek');
    expect(() => writeLlmConfig(VALID, broken)).not.toThrow();
    expect(() => writeLlmEnabled(true, broken)).not.toThrow();
    expect(() => clearLlmConfig(broken)).not.toThrow();

    const listener = vi.fn();
    const off = subscribeLlmPrefs(listener);
    writeLlmConfig(VALID, memStorage());
    writeLlmEnabled(true, memStorage());
    expect(listener).toHaveBeenCalledTimes(2);
    off();
    writeLlmEnabled(false, memStorage());
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('最近连接状态只存本机、可读回；改配置或清配置即失效；坏值回退 null', () => {
    const s = memStorage();
    expect(readLlmTestStatus(s)).toBeNull();
    writeLlmTestStatus({ ok: true, elapsedMs: 1234.6, model: 'mock-model', at: 1700000000000 }, s);
    expect(s.data.get('note.llm.lastTest')).toContain('mock-model');
    expect(readLlmTestStatus(s)).toEqual({ ok: true, elapsedMs: 1235, model: 'mock-model', at: 1700000000000 });
    expect(readLlmTestStatus(memStorage({ 'note.llm.lastTest': '{bad' }))).toBeNull();
    expect(readLlmTestStatus(memStorage({ 'note.llm.lastTest': '{"ok":true,"elapsedMs":-1,"model":"m","at":1}' }))).toBeNull();
    expect(readLlmTestStatus(memStorage({ 'note.llm.lastTest': '{"ok":"yes","elapsedMs":1,"model":"m","at":1}' }))).toBeNull();

    writeLlmConfig(VALID, s);
    expect(readLlmTestStatus(s)).toBeNull();
    writeLlmTestStatus({ ok: false, elapsedMs: 20, model: '', at: 2 }, s);
    expect(readLlmTestStatus(s)).toEqual({ ok: false, elapsedMs: 20, model: '', at: 2 });
    clearLlmConfig(s);
    expect(readLlmTestStatus(s)).toBeNull();
  });
});
