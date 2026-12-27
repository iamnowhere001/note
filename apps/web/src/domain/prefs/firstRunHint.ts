/** 首启轻提示（设备本地，不随同步 / 备份离开本机）：只记「看过或已写过第一条」，不存任何用户数据。 */
import { defaultPrefStorage, type PrefStorage } from './localPref.ts';

export const FIRST_RUN_HINT_KEY = 'note.firstRun.hint.v1';

/** 是否已关闭首启轻提示（仅当本机明确记过 dismissed 才是；坏值与存储异常都回退未关闭） */
export function firstRunHintDismissed(storage: PrefStorage | null = defaultPrefStorage()): boolean {
  try {
    return storage?.getItem(FIRST_RUN_HINT_KEY) === 'dismissed';
  } catch {
    return false;
  }
}

/** 记下首启轻提示已关闭（点了「知道了」或已写下第一条笔记）；存储不可用时静默忽略 */
export function dismissFirstRunHint(storage: PrefStorage | null = defaultPrefStorage()): void {
  try {
    storage?.setItem?.(FIRST_RUN_HINT_KEY, 'dismissed');
  } catch {
    // 存储不可用时仅本次会话隐藏
  }
}
