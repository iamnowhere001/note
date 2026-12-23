/** 网络与隐私开关的 React 订阅：组件通过 useSyncExternalStore 读取，设置页切换后立即生效 */
import { useSyncExternalStore } from 'react';
import {
  readAutoCheckUpdates,
  readAutoLoadImages,
  subscribeNetworkPrefs,
} from '../domain/prefs/networkPrefs.ts';

export function useAutoLoadImages(): boolean {
  return useSyncExternalStore(subscribeNetworkPrefs, readAutoLoadImages, readAutoLoadImages);
}

export function useAutoCheckUpdates(): boolean {
  return useSyncExternalStore(subscribeNetworkPrefs, readAutoCheckUpdates, readAutoCheckUpdates);
}