/**
 * 导出落地后的提示与动作（M185-03）：桌面客户端给「打开所在位置」，Android 壳落 MediaStore 后
 * 只提示已保存到「下载/note」（不显示桌面专属动作）；网页走浏览器下载不经过这里。
 */
import { exportedTo, savedToDownloads } from '../design/copy.ts';
import { revealActionLabel } from './desktop.ts';
import { runtimePlatform, type RuntimePlatform } from './runtime.ts';
import { tauriInvoke } from './tauri.ts';

export type ShowToast = (message: string, actionLabel?: string, action?: () => void) => void;

/** Android MediaStore 返回形如 `Download/note/xxx.zip` 的路径，提示里只取文件名 */
export function savedDownloadName(path: string): string {
  const parts = path.split(/[\\/]/).filter((part) => part.length > 0);
  return parts[parts.length - 1] ?? path;
}

/** 纯函数：导出成功提示文案与是否需要「打开所在位置」动作 */
export function savedExportNotice(
  path: string,
  platform: RuntimePlatform = runtimePlatform(),
): { message: string; reveal: boolean } {
  if (platform === 'android') {
    return { message: savedToDownloads(savedDownloadName(path)), reveal: false };
  }
  return { message: exportedTo(path), reveal: platform !== 'web' };
}

/** 导出成功后统一提示：Android 仅提示落点，桌面壳附「打开所在位置」，失败回退 failMessage */
export function showSavedExport(path: string, showToast: ShowToast, failMessage: string): void {
  const notice = savedExportNotice(path);
  if (!notice.reveal) {
    showToast(notice.message);
    return;
  }
  showToast(notice.message, revealActionLabel(), () => {
    void tauriInvoke('reveal_in_finder', { path }).catch(() => showToast(failMessage));
  });
}
