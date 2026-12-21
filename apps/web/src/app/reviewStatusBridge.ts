/** 桌面托盘「今日是否已回顾」桥：把本地回顾状态同步给 Tauri 菜单栏（Web 端安静忽略） */
import { isTauri, tauriInvoke } from './tauri.ts';

/** 通知桌面端托盘：明日/今日状态；只在状态变化时调用，失败静默（托盘未就绪不影响主流程） */
export async function pushReviewStatus(reviewed: boolean): Promise<void> {
  if (!isTauri()) return;
  try {
    await tauriInvoke('set_review_status', { reviewed });
  } catch {
    // 托盘尚未就绪或命令不可用：安静忽略
  }
}
