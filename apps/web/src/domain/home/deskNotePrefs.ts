/**
 * 桌边旧笺的本机偏好（M173-05 / 提案 B）：开关、每天「换一张」的盐值、收起今日的日期。
 * 全部只存设备本地（localStorage），不进同步、不上报；存储不可用时退回默认（开 / 盐 0 / 未收起）。
 */
import { createLocalFlag, createPrefChannel, defaultPrefStorage, type PrefStorage } from '../prefs/localPref.ts';

export const DESK_ENABLED_KEY = 'note.desk.enabled';
export const DESK_HIDDEN_KEY = 'note.desk.hidden';
const SALT_PREFIX = 'note.desk.salt.';

const deskChannel = createPrefChannel();
const enabledFlag = createLocalFlag(DESK_ENABLED_KEY, true, deskChannel);

export function readDeskEnabled(storage: PrefStorage | null = defaultPrefStorage()): boolean {
  return enabledFlag.read(storage);
}

export function writeDeskEnabled(enabled: boolean, storage: PrefStorage | null = defaultPrefStorage()): void {
  enabledFlag.write(enabled, storage);
}

/** 订阅开关变更（设置弹窗改完开关后，底层未卸载的首页旧笺要立即隐藏 / 出现） */
export function subscribeDeskEnabled(listener: () => void): () => void {
  return deskChannel.subscribe(listener);
}

/** 当天「换一张」的盐值：默认 0；每点一次 +1，只影响本机当天 */
export function readDeskSalt(date: string, storage: PrefStorage | null = defaultPrefStorage()): number {
  if (!storage) return 0;
  try {
    const raw = storage.getItem(SALT_PREFIX + date);
    const n = raw === null ? 0 : Number.parseInt(raw, 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function bumpDeskSalt(date: string, storage: PrefStorage | null = defaultPrefStorage()): number {
  const next = readDeskSalt(date, storage) + 1;
  try {
    storage?.setItem?.(SALT_PREFIX + date, String(next));
  } catch {
    // 存储不可用时只在本次会话生效
  }
  return next;
}

/** 今天是否已点过「收起今日」（存的就是被收起那天的本地日期） */
export function isDeskHidden(date: string, storage: PrefStorage | null = defaultPrefStorage()): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(DESK_HIDDEN_KEY) === date;
  } catch {
    return false;
  }
}

export function hideDeskToday(date: string, storage: PrefStorage | null = defaultPrefStorage()): void {
  try {
    storage?.setItem?.(DESK_HIDDEN_KEY, date);
  } catch {
    // 存储不可用时仅本次会话不显示
  }
  // 收起今日后通知订阅者：首页据此把被旧笺让出的「那年今日」入口放回来（S 去重）
  deskChannel.notify();
}
