/** 网络与隐私开关（设置 › 网络与隐私）：只存设备本地 localStorage，默认开启。
 *  - 自动加载网络图片：关闭后不在本机也无缓存的图片不再自动从自己的服务器下载，界面显示占位并可点击单独加载
 *  - 自动检查更新：关闭后桌面端启动/回前台/定时复查与移动端关于页都不自动请求版本信息（手动检查仍可用）
 */
import { createLocalFlag, createPrefChannel, defaultPrefStorage, type PrefStorage } from './localPref.ts';

const AUTO_IMAGES_KEY = 'note.network.autoImages';
const AUTO_UPDATE_KEY = 'note.network.autoUpdate';

export type NetworkStorage = PrefStorage;

const channel = createPrefChannel();
const autoImagesFlag = createLocalFlag(AUTO_IMAGES_KEY, true, channel);
const autoUpdateFlag = createLocalFlag(AUTO_UPDATE_KEY, true, channel);

/** 自动加载网络图片：默认开启；只有明确存了 'off' 才关闭；存储异常回退开启 */
export function readAutoLoadImages(storage: NetworkStorage | null = defaultPrefStorage()): boolean {
  return autoImagesFlag.read(storage);
}

export function writeAutoLoadImages(enabled: boolean, storage: NetworkStorage | null = defaultPrefStorage()): void {
  autoImagesFlag.write(enabled, storage);
}

/** 自动检查更新：默认开启；只有明确存了 'off' 才关闭；存储异常回退开启 */
export function readAutoCheckUpdates(storage: NetworkStorage | null = defaultPrefStorage()): boolean {
  return autoUpdateFlag.read(storage);
}

export function writeAutoCheckUpdates(enabled: boolean, storage: NetworkStorage | null = defaultPrefStorage()): void {
  autoUpdateFlag.write(enabled, storage);
}

/** 订阅网络与隐私开关变化（设置页切换后，已渲染的图片占位与关于页立即响应） */
export function subscribeNetworkPrefs(listener: () => void): () => void {
  return channel.subscribe(listener);
}