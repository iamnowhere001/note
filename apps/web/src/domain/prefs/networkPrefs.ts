/** 网络与隐私开关（设置 › 网络与隐私）：只存设备本地 localStorage，默认开启。
 *  - 自动加载网络图片：关闭后不在本机也无缓存的图片不再自动从自己的服务器下载，界面显示占位并可点击单独加载
 *  - 自动检查更新：关闭后桌面端启动/回前台/定时复查与移动端关于页都不自动请求版本信息（手动检查仍可用）
 */
const AUTO_IMAGES_KEY = 'note.network.autoImages';
const AUTO_UPDATE_KEY = 'note.network.autoUpdate';

export interface NetworkStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultStorage(): NetworkStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

function readOn(key: string, storage: NetworkStorage | null): boolean {
  try {
    return storage?.getItem(key) !== 'off';
  } catch {
    return true;
  }
}

function writeFlag(key: string, enabled: boolean, storage: NetworkStorage | null): void {
  try {
    storage?.setItem(key, enabled ? 'on' : 'off');
  } catch {
    // 存储不可用时保持默认
  }
  notify();
}

/** 自动加载网络图片：默认开启；只有明确存了 'off' 才关闭；存储异常回退开启 */
export function readAutoLoadImages(storage: NetworkStorage | null = defaultStorage()): boolean {
  return readOn(AUTO_IMAGES_KEY, storage);
}

export function writeAutoLoadImages(enabled: boolean, storage: NetworkStorage | null = defaultStorage()): void {
  writeFlag(AUTO_IMAGES_KEY, enabled, storage);
}

/** 自动检查更新：默认开启；只有明确存了 'off' 才关闭；存储异常回退开启 */
export function readAutoCheckUpdates(storage: NetworkStorage | null = defaultStorage()): boolean {
  return readOn(AUTO_UPDATE_KEY, storage);
}

export function writeAutoCheckUpdates(enabled: boolean, storage: NetworkStorage | null = defaultStorage()): void {
  writeFlag(AUTO_UPDATE_KEY, enabled, storage);
}

/** 订阅网络与隐私开关变化（设置页切换后，已渲染的图片占位与关于页立即响应） */
export function subscribeNetworkPrefs(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}