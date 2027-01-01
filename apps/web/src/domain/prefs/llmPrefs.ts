/** 可选大模型增强的设备本地偏好（ADR-0032）：只存 localStorage，默认关闭，不随同步/备份离开本机
 *  M182-01：支持保存多个模型配置并切换；当前配置继续镜像到旧版单配置键，旧数据读取时自动迁移为一个配置 */
import type { LlmProviderId } from '../../design/llmCopy.ts';
import { MAX_LLM_PROFILES } from '../../design/llmCopy.ts';
import {
  defaultLlmConfig,
  normalizeLlmConfig,
  toLlmProviderId,
  validateLlmConfig,
  type LlmConfig,
} from '../ai/llmConfig.ts';
import { isRecord } from '../common/guards.ts';
import { createLocalFlag, createPrefChannel, defaultPrefStorage, type PrefStorage } from './localPref.ts';

const ENABLED_KEY = 'note.llm.enabled';
const PROFILES_KEY = 'note.llm.profiles';
const PROVIDER_KEY = 'note.llm.provider';
const BASE_URL_KEY = 'note.llm.baseUrl';
const MODEL_KEY = 'note.llm.model';
const API_KEY_KEY = 'note.llm.apiKey';
const TEST_STATUS_KEY = 'note.llm.lastTest';

export const DEFAULT_LLM_PROFILE_ID = 'default';

export type LlmStorage = PrefStorage;

export interface LlmProfile extends LlmConfig {
  id: string;
}

export interface LlmPrefs {
  enabled: boolean;
  /** 当前选中模型的配置（所有 AI 功能只读它） */
  config: LlmConfig;
  profiles: readonly LlmProfile[];
  activeProfileId: string;
}

/** 最近一次「测试连接」结果（只存本机，配置一改即失效） */
export interface LlmTestStatus {
  ok: boolean;
  elapsedMs: number;
  model: string;
  at: number;
}

interface LlmProfileStore {
  profiles: LlmProfile[];
  activeId: string;
}

const channel = createPrefChannel();
const enabledFlag = createLocalFlag(ENABLED_KEY, false, channel);

/** 默认关闭：只有明确存了 'on' 才开启；坏值与存储异常一律按关闭处理 */
export function readLlmEnabled(storage: LlmStorage | null = defaultPrefStorage()): boolean {
  return enabledFlag.read(storage);
}

export function writeLlmEnabled(enabled: boolean, storage: LlmStorage | null = defaultPrefStorage()): void {
  enabledFlag.write(enabled, storage);
}

function normalizeProfile(raw: unknown): LlmProfile | null {
  if (!isRecord(raw)) return null;
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (id.length === 0 || id.length > 40) return null;
  const input: Partial<LlmConfig> = {
    provider: typeof raw.provider === 'string' ? toLlmProviderId(raw.provider) : defaultLlmConfig().provider,
  };
  if (typeof raw.baseUrl === 'string') input.baseUrl = raw.baseUrl;
  if (typeof raw.model === 'string') input.model = raw.model;
  if (typeof raw.apiKey === 'string') input.apiKey = raw.apiKey;
  return { id, ...normalizeLlmConfig(input) };
}

/** 解析多模型存储：坏 JSON / 空列表返回 null（调用方回退旧键或默认）；丢弃非法与重复 id 的条目 */
function parseProfiles(raw: string): LlmProfileStore | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || !Array.isArray(parsed.profiles)) return null;
  const profiles: LlmProfile[] = [];
  const seen = new Set<string>();
  for (const item of parsed.profiles) {
    if (profiles.length >= MAX_LLM_PROFILES) break;
    const profile = normalizeProfile(item);
    if (!profile || seen.has(profile.id)) continue;
    seen.add(profile.id);
    profiles.push(profile);
  }
  if (profiles.length === 0) return null;
  const requested = typeof parsed.activeId === 'string' ? parsed.activeId : '';
  const activeId = profiles.some((profile) => profile.id === requested) ? requested : profiles[0]!.id;
  return { profiles, activeId };
}

/** 旧版单配置键（也可能是外部写入的种子）读作默认 id 的单个模型 */
function readLegacyProfile(storage: LlmStorage | null): LlmProfile {
  const fallback = defaultLlmConfig();
  try {
    const provider: LlmProviderId = toLlmProviderId(storage?.getItem(PROVIDER_KEY) ?? fallback.provider);
    return {
      id: DEFAULT_LLM_PROFILE_ID,
      ...normalizeLlmConfig({
        provider,
        baseUrl: storage?.getItem(BASE_URL_KEY) ?? fallback.baseUrl,
        model: storage?.getItem(MODEL_KEY) ?? fallback.model,
        apiKey: storage?.getItem(API_KEY_KEY) ?? '',
      }),
    };
  } catch {
    return { id: DEFAULT_LLM_PROFILE_ID, ...fallback };
  }
}

// 首屏每张卡片都会经 useSyncExternalStore 反复读配置：同 raw 只解析一次（M186-01）
let cachedProfilesRaw: string | null = null;
let cachedProfilesStore: LlmProfileStore | null = null;

function cloneStore(store: LlmProfileStore): LlmProfileStore {
  return { activeId: store.activeId, profiles: store.profiles.map((profile) => ({ ...profile })) };
}

function readStore(storage: LlmStorage | null): LlmProfileStore {
  let raw: string | null = null;
  try {
    raw = storage?.getItem(PROFILES_KEY) ?? null;
  } catch {
    // 读失败回退旧键 / 默认配置
  }
  if (raw) {
    if (raw === cachedProfilesRaw && cachedProfilesStore) return cloneStore(cachedProfilesStore);
    const parsed = parseProfiles(raw);
    if (parsed) {
      cachedProfilesRaw = raw;
      cachedProfilesStore = parsed;
      return cloneStore(parsed);
    }
  }
  const legacy = readLegacyProfile(storage);
  return { profiles: [legacy], activeId: legacy.id };
}

function activeProfileOf(store: LlmProfileStore): LlmProfile {
  const found = store.profiles.find((profile) => profile.id === store.activeId);
  if (found) return found;
  const first = store.profiles[0];
  return first ?? { id: DEFAULT_LLM_PROFILE_ID, ...defaultLlmConfig() };
}

function configOf(profile: LlmProfile): LlmConfig {
  return { provider: profile.provider, baseUrl: profile.baseUrl, model: profile.model, apiKey: profile.apiKey };
}

/** 写入配置列表，并把当前模型镜像到旧版单配置键；配置变更一律让上次连接结果失效 */
function persistStore(store: LlmProfileStore, storage: LlmStorage | null): void {
  const active = activeProfileOf(store);
  try {
    storage?.setItem?.(PROFILES_KEY, JSON.stringify({ activeId: store.activeId, profiles: store.profiles }));
    storage?.setItem?.(PROVIDER_KEY, active.provider);
    storage?.setItem?.(BASE_URL_KEY, active.baseUrl);
    storage?.setItem?.(MODEL_KEY, active.model);
    storage?.setItem?.(API_KEY_KEY, active.apiKey);
    storage?.removeItem?.(TEST_STATUS_KEY);
  } catch {
    // 存储不可用时忽略写入
  }
  channel.notify();
}

export function readLlmConfig(storage: LlmStorage | null = defaultPrefStorage()): LlmConfig {
  return configOf(activeProfileOf(readStore(storage)));
}

/** 覆盖当前选中模型的配置（其它已保存模型保持不变） */
export function writeLlmConfig(config: LlmConfig, storage: LlmStorage | null = defaultPrefStorage()): void {
  const store = readStore(storage);
  const normalized = normalizeLlmConfig(config);
  const index = store.profiles.findIndex((profile) => profile.id === store.activeId);
  if (index >= 0) {
    store.profiles = store.profiles.map((profile, i) => (i === index ? { ...normalized, id: profile.id } : profile));
  } else {
    store.profiles = [...store.profiles, { ...normalized, id: store.activeId }];
  }
  persistStore(store, storage);
}

function nextProfileId(profiles: readonly LlmProfile[]): string {
  let max = 0;
  for (const profile of profiles) {
    const match = /^p(\d+)$/.exec(profile.id);
    if (match) max = Math.max(max, Number(match[1]));
  }
  for (let n = max + 1; ; n += 1) {
    const id = `p${n}`;
    if (!profiles.some((profile) => profile.id === id)) return id;
  }
}

/** 添加一个新的模型配置（默认预填 DeepSeek 地址与模型、密钥留空）并设为当前使用；达到上限返回 null */
export function addLlmProfile(storage: LlmStorage | null = defaultPrefStorage()): LlmProfile | null {
  const store = readStore(storage);
  if (store.profiles.length >= MAX_LLM_PROFILES) return null;
  const profile: LlmProfile = { id: nextProfileId(store.profiles), ...defaultLlmConfig() };
  store.profiles = [...store.profiles, profile];
  store.activeId = profile.id;
  persistStore(store, storage);
  return profile;
}

/** 切换当前使用的模型；id 不存在返回 false 且不写存储 */
export function selectLlmProfile(id: string, storage: LlmStorage | null = defaultPrefStorage()): boolean {
  const store = readStore(storage);
  if (!store.profiles.some((profile) => profile.id === id)) return false;
  if (store.activeId !== id) {
    store.activeId = id;
    persistStore(store, storage);
  }
  return true;
}

/** 删除一个已保存的模型；只剩一个时拒绝删除；删的是当前使用则回落到剩余第一个 */
export function removeLlmProfile(id: string, storage: LlmStorage | null = defaultPrefStorage()): boolean {
  const store = readStore(storage);
  if (store.profiles.length <= 1) return false;
  const rest = store.profiles.filter((profile) => profile.id !== id);
  if (rest.length === store.profiles.length) return false;
  const activeId = store.activeId === id ? rest[0]!.id : store.activeId;
  persistStore({ profiles: rest, activeId }, storage);
  return true;
}

/** 清除全部大模型配置（包括所有已保存模型与 API Key）并把开关关掉 */
export function clearLlmConfig(storage: LlmStorage | null = defaultPrefStorage()): void {
  try {
    storage?.removeItem?.(ENABLED_KEY);
    storage?.removeItem?.(PROFILES_KEY);
    storage?.removeItem?.(PROVIDER_KEY);
    storage?.removeItem?.(BASE_URL_KEY);
    storage?.removeItem?.(MODEL_KEY);
    storage?.removeItem?.(API_KEY_KEY);
    storage?.removeItem?.(TEST_STATUS_KEY);
  } catch {
    // 存储不可用时保持原状
  }
  channel.notify();
}

export function readLlmPrefs(storage: LlmStorage | null = defaultPrefStorage()): LlmPrefs {
  const store = readStore(storage);
  return {
    enabled: readLlmEnabled(storage),
    config: configOf(activeProfileOf(store)),
    profiles: store.profiles,
    activeProfileId: store.activeId,
  };
}

/** 功能调用前的唯一闸门：必须开关为开且当前配置通过校验，否则返回 null（绝不发请求） */
export function readActiveLlmConfig(storage: LlmStorage | null = defaultPrefStorage()): LlmConfig | null {
  if (!readLlmEnabled(storage)) return null;
  const config = readLlmConfig(storage);
  return validateLlmConfig(config).ok ? config : null;
}

export function readLlmTestStatus(storage: LlmStorage | null = defaultPrefStorage()): LlmTestStatus | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(TEST_STATUS_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const rec = parsed as Record<string, unknown>;
    if (
      typeof rec.ok !== 'boolean' ||
      typeof rec.elapsedMs !== 'number' ||
      !Number.isFinite(rec.elapsedMs) ||
      rec.elapsedMs < 0
    )
      return null;
    if (typeof rec.model !== 'string' || typeof rec.at !== 'number' || !Number.isFinite(rec.at)) return null;
    return { ok: rec.ok, elapsedMs: Math.round(rec.elapsedMs), model: rec.model, at: rec.at };
  } catch {
    return null;
  }
}

export function writeLlmTestStatus(status: LlmTestStatus, storage: LlmStorage | null = defaultPrefStorage()): void {
  try {
    storage?.setItem?.(
      TEST_STATUS_KEY,
      JSON.stringify({
        ok: status.ok,
        elapsedMs: Math.max(0, Math.round(status.elapsedMs)),
        model: status.model,
        at: status.at,
      }),
    );
  } catch {
    // 存储不可用时仅本次会话生效
  }
}

/** 订阅大模型配置变化（设置页、漫步与地图入口即时响应开关） */
export function subscribeLlmPrefs(listener: () => void): () => void {
  return channel.subscribe(listener);
}
