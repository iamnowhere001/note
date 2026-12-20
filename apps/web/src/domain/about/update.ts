/** 检查更新（纯函数与平台判定）：只有桌面端与移动端有版本更新，网页版刷新即是部署的最新版本 */
import { compareVersions } from '../../design/settingsCopy.ts';

export type UpdateVerdict = 'latest' | 'available';

/** 当前版本与最新版本比较：远端更高提示有新版本，否则视为已是最新 */
export function judgeUpdate(current: string, latest: string): UpdateVerdict {
  return compareVersions(latest, current) > 0 ? 'available' : 'latest';
}

/** 是否移动端客户端：手机/平板 UA，或触屏粗指针且处于窄屏布局 */
export function isMobileClient(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  if (/Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(navigator.userAgent)) return true;
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return coarse && window.innerWidth <= 767;
}