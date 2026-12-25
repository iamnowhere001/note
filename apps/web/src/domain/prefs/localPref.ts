/** 设备本地偏好存储内核（M92-02）：安全访问 localStorage、'on'/'off' 开关与 JSON 归一化读写，供各本机偏好模块复用 */

export interface PrefStorage {
  getItem(key: string): string | null;
  setItem?(key: string, value: string): void;
  removeItem?(key: string): void;
}

/** 取 localStorage；不存在（SSR / 测试 / Worker）或被禁用时返回 null */
export function defaultPrefStorage(): PrefStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** 变更通知频道：同组开关共用一个频道时，任一开关写入都会通知订阅者 */
export interface PrefChannel {
  subscribe(listener: () => void): () => void;
  notify(): void;
}

export function createPrefChannel(): PrefChannel {
  const listeners = new Set<() => void>();
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    notify() {
      for (const listener of [...listeners]) listener();
    },
  };
}

export interface LocalFlag {
  read(storage?: PrefStorage | null): boolean;
  write(enabled: boolean, storage?: PrefStorage | null): void;
}

/**
 * 'on'/'off' 布尔开关：值只存 'on' 或 'off'；缺省、坏值与存储异常一律回退 defaultValue；
 * 每次写入（即使存储不可用）都会通知频道订阅者。
 */
export function createLocalFlag(key: string, defaultValue: boolean, channel: PrefChannel = createPrefChannel()): LocalFlag {
  return {
    read(storage = defaultPrefStorage()) {
      try {
        const raw = storage?.getItem(key);
        if (raw === 'on') return true;
        if (raw === 'off') return false;
        return defaultValue;
      } catch {
        return defaultValue;
      }
    },
    write(enabled, storage = defaultPrefStorage()) {
      try {
        storage?.setItem?.(key, enabled ? 'on' : 'off');
      } catch {
        // 存储不可用时保持原状
      }
      channel.notify();
    },
  };
}

export interface LocalJsonPref<T> {
  read(storage?: PrefStorage | null): T;
  write(value: T, storage?: PrefStorage | null): void;
}

/**
 * JSON 偏好读写：读取走「getItem → JSON.parse → normalize」，缺省、坏 JSON 或存储异常回退 fallback()；
 * 写入前先 normalize 再序列化，配额不足或存储不可用时静默忽略。
 */
export function createLocalJsonPref<T>(
  key: string,
  normalize: (raw: unknown) => T,
  fallback: () => T,
): LocalJsonPref<T> {
  return {
    read(storage = defaultPrefStorage()) {
      if (!storage) return fallback();
      try {
        const raw = storage.getItem(key);
        return normalize(raw ? (JSON.parse(raw) as unknown) : null);
      } catch {
        return fallback();
      }
    },
    write(value, storage = defaultPrefStorage()) {
      if (!storage?.setItem) return;
      try {
        storage.setItem(key, JSON.stringify(normalize(value)));
      } catch {
        // 配额不足或隐私模式：仅本次会话生效
      }
    },
  };
}