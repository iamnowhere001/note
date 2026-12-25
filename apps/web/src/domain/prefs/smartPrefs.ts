/** 本地智能开关（M7-01 / ADR-0015 / ADR-0027）：只存设备本地，默认开启；关掉后行为与没有这项功能一致 */
import { createLocalFlag, createPrefChannel, defaultPrefStorage, type PrefStorage } from './localPref.ts';

const RELATED_KEY = 'note.smart.related';
const WALK_GUIDE_KEY = 'note.smart.walkGuide';

export type SmartStorage = PrefStorage;

const channel = createPrefChannel();
const relatedFlag = createLocalFlag(RELATED_KEY, true, channel);
const walkGuideFlag = createLocalFlag(WALK_GUIDE_KEY, true, channel);

/** 笔记联想（想起另一张）开关：默认开启；只有明确存了 'off' 才关闭；存储异常回退开启 */
export function readRelatedEnabled(storage: SmartStorage | null = defaultPrefStorage()): boolean {
  return relatedFlag.read(storage);
}

export function writeRelatedEnabled(enabled: boolean, storage: SmartStorage | null = defaultPrefStorage()): void {
  relatedFlag.write(enabled, storage);
}

/** 漫步向导（沿途一问）开关：默认开启；关闭后漫步页不显示提示，也不读取任何批注缓存 */
export function readWalkGuideEnabled(storage: SmartStorage | null = defaultPrefStorage()): boolean {
  return walkGuideFlag.read(storage);
}

export function writeWalkGuideEnabled(enabled: boolean, storage: SmartStorage | null = defaultPrefStorage()): void {
  walkGuideFlag.write(enabled, storage);
}

/** 订阅智能开关变化（设置页切换后，已渲染的笔记与漫步页立即隐藏/显示入口） */
export function subscribeSmartPrefs(listener: () => void): () => void {
  return channel.subscribe(listener);
}