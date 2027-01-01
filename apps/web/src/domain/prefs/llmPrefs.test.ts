import { describe, expect, it, vi } from 'vitest';
import { MAX_LLM_PROFILES } from '../../design/llmCopy.ts';
import {
  addLlmProfile,
  clearLlmConfig,
  readActiveLlmConfig,
  readLlmConfig,
  readLlmEnabled,
  readLlmPrefs,
  readLlmTestStatus,
  removeLlmProfile,
  selectLlmProfile,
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
    expect(readLlmConfig(s)).toEqual({
      provider: 'deepseek',
      baseUrl: 'https://api.deepseek.com',
      model: 'deepseek-flash',
      apiKey: '',
    });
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
    expect(readLlmPrefs(s)).toEqual({
      enabled: true,
      config: VALID,
      profiles: [{ id: 'default', ...VALID }],
      activeProfileId: 'default',
    });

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
    expect(
      readLlmTestStatus(memStorage({ 'note.llm.lastTest': '{"ok":true,"elapsedMs":-1,"model":"m","at":1}' })),
    ).toBeNull();
    expect(
      readLlmTestStatus(memStorage({ 'note.llm.lastTest': '{"ok":"yes","elapsedMs":1,"model":"m","at":1}' })),
    ).toBeNull();

    writeLlmConfig(VALID, s);
    expect(readLlmTestStatus(s)).toBeNull();
    writeLlmTestStatus({ ok: false, elapsedMs: 20, model: '', at: 2 }, s);
    expect(readLlmTestStatus(s)).toEqual({ ok: false, elapsedMs: 20, model: '', at: 2 });
    clearLlmConfig(s);
    expect(readLlmTestStatus(s)).toBeNull();
  });
});

const ZHIPU = {
  provider: 'zhipu' as const,
  baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
  model: 'glm-5.4',
  apiKey: 'zhipu-key',
};

describe('AI 配置 · 多模型本地存储（M182-01）', () => {
  it('旧版单配置键读取为第一个已保存模型，不主动写新键；之后写入才落盘', () => {
    const s = memStorage({
      'note.llm.provider': 'zhipu',
      'note.llm.baseUrl': ZHIPU.baseUrl,
      'note.llm.model': 'glm-5.4',
      'note.llm.apiKey': 'legacy-key',
    });
    const prefs = readLlmPrefs(s);
    expect(prefs.profiles).toEqual([{ id: 'default', ...ZHIPU, apiKey: 'legacy-key' }]);
    expect(prefs.activeProfileId).toBe('default');
    expect(prefs.config).toEqual({ ...ZHIPU, apiKey: 'legacy-key' });
    expect(s.data.has('note.llm.profiles')).toBe(false);

    writeLlmConfig({ ...prefs.config, model: 'glm-5.1' }, s);
    expect(JSON.parse(s.data.get('note.llm.profiles') ?? '{}')).toEqual({
      activeId: 'default',
      profiles: [{ id: 'default', ...ZHIPU, apiKey: 'legacy-key', model: 'glm-5.1' }],
    });
  });

  it('可添加、切换、删除多个模型：各自配置与密钥互不覆盖，当前模型镜像到旧键', () => {
    const s = memStorage();
    writeLlmConfig(VALID, s);
    const added = addLlmProfile(s);
    expect(added).toEqual({
      id: 'p1',
      provider: 'deepseek',
      baseUrl: 'https://api.deepseek.com',
      model: 'deepseek-flash',
      apiKey: '',
    });
    writeLlmConfig(ZHIPU, s);
    let prefs = readLlmPrefs(s);
    expect(prefs.profiles).toHaveLength(2);
    expect(prefs.activeProfileId).toBe('p1');
    expect(prefs.config).toEqual(ZHIPU);
    expect(prefs.profiles[0]?.apiKey).toBe('test-key');

    expect(selectLlmProfile('default', s)).toBe(true);
    prefs = readLlmPrefs(s);
    expect(prefs.activeProfileId).toBe('default');
    expect(prefs.config).toEqual(VALID);
    expect(s.data.get('note.llm.provider')).toBe('deepseek');
    expect(s.data.get('note.llm.apiKey')).toBe('test-key');
    expect(s.data.get('note.llm.model')).toBe('deepseek-flash');
    expect(prefs.profiles[1]).toEqual({ id: 'p1', ...ZHIPU });

    // 切换不存在的 id 不改存储
    expect(selectLlmProfile('missing', s)).toBe(false);
    expect(readLlmPrefs(s).activeProfileId).toBe('default');

    // 删除当前配置：回落到剩余第一个；不能删除最后一个
    expect(removeLlmProfile('default', s)).toBe(true);
    prefs = readLlmPrefs(s);
    expect(prefs.profiles).toEqual([{ id: 'p1', ...ZHIPU }]);
    expect(prefs.activeProfileId).toBe('p1');
    expect(s.data.get('note.llm.apiKey')).toBe('zhipu-key');
    expect(removeLlmProfile('p1', s)).toBe(false);
    expect(removeLlmProfile('missing', s)).toBe(false);
    expect(readLlmPrefs(s).profiles).toHaveLength(1);
  });

  it('模型数量到上限后拒绝添加；坏 JSON 回退旧键或默认配置并丢弃非法条目', () => {
    const s = memStorage();
    writeLlmConfig(VALID, s);
    const ids = new Set<string>();
    for (let i = 1; i < MAX_LLM_PROFILES; i += 1) {
      const added = addLlmProfile(s);
      expect(added).not.toBeNull();
      ids.add(added?.id ?? '');
    }
    expect(ids.size).toBe(MAX_LLM_PROFILES - 1);
    expect(addLlmProfile(s)).toBeNull();
    expect(readLlmPrefs(s).profiles).toHaveLength(MAX_LLM_PROFILES);

    const broken = memStorage({
      'note.llm.profiles': '{bad',
      'note.llm.model': 'legacy-model',
      'note.llm.apiKey': 'k',
    });
    expect(readLlmPrefs(broken).profiles[0]?.model).toBe('legacy-model');

    const messy = memStorage({
      'note.llm.profiles': JSON.stringify({
        activeId: 'ghost',
        profiles: [
          null,
          { id: '' },
          { id: 'a', provider: 'unknown', model: ' m ', apiKey: ' k ' },
          { id: 'a', model: 'dup' },
        ],
      }),
    });
    const prefs = readLlmPrefs(messy);
    expect(prefs.profiles).toEqual([
      { id: 'a', provider: 'custom', baseUrl: 'https://api.deepseek.com', model: 'm', apiKey: 'k' },
    ]);
    expect(prefs.activeProfileId).toBe('a');

    const empty = memStorage({
      'note.llm.profiles': JSON.stringify({ activeId: 'a', profiles: [] }),
      'note.llm.apiKey': 'old',
    });
    expect(readLlmPrefs(empty).profiles[0]?.apiKey).toBe('old');
  });

  it('同一原始串只解析一次；写入与外部变更都能立即反映，不污染缓存', () => {
    const raw = JSON.stringify({
      activeId: 'default',
      profiles: [
        {
          id: 'default',
          provider: 'deepseek',
          baseUrl: 'https://api.deepseek.com',
          model: 'cache-probe-1',
          apiKey: 'k',
        },
      ],
    });
    const s = memStorage({ 'note.llm.profiles': raw });
    const spy = vi.spyOn(JSON, 'parse');
    try {
      expect(readLlmConfig(s).model).toBe('cache-probe-1');
      const first = spy.mock.calls.length;
      expect(first).toBeGreaterThan(0);
      for (let i = 0; i < 100; i += 1) expect(readLlmConfig(s).model).toBe('cache-probe-1');
      expect(spy.mock.calls.length).toBe(first);

      writeLlmConfig(
        { provider: 'deepseek', baseUrl: 'https://api.deepseek.com', model: 'cache-probe-2', apiKey: 'k2' },
        s,
      );
      expect(readLlmConfig(s).model).toBe('cache-probe-2');
      expect(spy.mock.calls.length).toBeGreaterThan(first);

      const raw2 = JSON.stringify({
        activeId: 'default',
        profiles: [
          {
            id: 'default',
            provider: 'deepseek',
            baseUrl: 'https://api.deepseek.com',
            model: 'cache-probe-3',
            apiKey: 'k3',
          },
        ],
      });
      s.data.set('note.llm.profiles', raw2);
      expect(readLlmConfig(s).model).toBe('cache-probe-3');

      // 返回的对象是副本：调用方改返回值不会影响下次读取
      const firstRead = readLlmPrefs(s);
      (firstRead.profiles[0] as { model: string }).model = 'mutated';
      expect(readLlmPrefs(s).profiles[0]?.model).toBe('cache-probe-3');
    } finally {
      spy.mockRestore();
    }
  });

  it('清空配置会移除全部模型；增删切换都会通知订阅者', () => {
    const s = memStorage();
    const listener = vi.fn();
    const off = subscribeLlmPrefs(listener);
    addLlmProfile(s);
    expect(listener).toHaveBeenCalledTimes(1);
    addLlmProfile(s);
    selectLlmProfile('default', s);
    removeLlmProfile('p1', s);
    expect(listener).toHaveBeenCalledTimes(4);
    off();
    clearLlmConfig(s);
    expect(s.data.has('note.llm.profiles')).toBe(false);
    expect(readLlmPrefs(s).profiles).toHaveLength(1);
    expect(readLlmPrefs(s).config).toEqual({
      provider: 'deepseek',
      baseUrl: 'https://api.deepseek.com',
      model: 'deepseek-flash',
      apiKey: '',
    });
  });
});
