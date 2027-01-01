/** Android 后台任务节奏（M186-01）：冷启首屏优先，把空闲预取 / 首轮同步 / 轮询让到首屏可交互之后。 */
import type { RuntimePlatform } from './runtime.ts';

/** 首屏可交互后再开始的启动同步延迟（ms）；Web 与桌面端保持 0（立即） */
export const ANDROID_INITIAL_SYNC_DELAY_MS = 900;

/** 当前平台的首启自动同步延迟：Android 壳体主线程紧，先让卡片首帧落地再拉远程 */
export function initialAutoSyncDelay(platform: RuntimePlatform): number {
  return platform === 'android' ? ANDROID_INITIAL_SYNC_DELAY_MS : 0;
}

/** 可编辑焦点判定（纯函数便于单测）：输入框 / 文本域 / 下拉框 / contenteditable 都算正在书写 */
export function isEditingElement(tagName: string, isContentEditable: boolean): boolean {
  if (isContentEditable) return true;
  const tag = tagName.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

/** 15s 轮询同步是否让路：仅 Android 壳在用户正在输入时跳过本轮（写入后的 scheduleSync 仍正常跑） */
export function shouldSkipPollSync(platform: RuntimePlatform, tagName: string, isContentEditable: boolean): boolean {
  return platform === 'android' && isEditingElement(tagName, isContentEditable);
}
