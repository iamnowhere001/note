/** 桌面托盘「今日是否已回顾」桥：把本地回顾状态同步给 Tauri 菜单栏（Web 端安静忽略） */
import { tauriInvoke } from './tauri.ts';
import { runtimeCapabilities } from './runtime.ts';
import { watchTodayReview } from '../domain/review/reviewStatus.ts';

/** 通知桌面端托盘：明日/今日状态；只在状态变化时调用，失败静默（托盘未就绪不影响主流程） */
export async function pushReviewStatus(reviewed: boolean): Promise<void> {
  if (!runtimeCapabilities().tray) return;
  try {
    await tauriInvoke('set_review_status', { reviewed });
  } catch {
    // 托盘尚未就绪或命令不可用：安静忽略
  }
}

/** 启动托盘回顾标记同步；Android / Web 没有托盘能力时返回空清理函数，不订阅也不发 IPC */
export function startReviewTraySync(): () => void {
  if (!runtimeCapabilities().tray) return () => undefined;
  return watchTodayReview((done) => {
    void pushReviewStatus(done);
  });
}
