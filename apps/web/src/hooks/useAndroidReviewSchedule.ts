/** Android 壳：启动时与回顾偏好变更时把提醒时刻同步给原生闹钟（M185-05）；其他平台空操作 */
import { useEffect } from 'react';
import { isAndroidShell } from '../app/runtime.ts';
import { syncAndroidReviewReminder } from '../app/androidReview.ts';
import { readReviewPrefs, subscribeReviewPrefs } from '../domain/review/reviewPrefs.ts';

export function useAndroidReviewSchedule(): void {
  useEffect(() => {
    if (!isAndroidShell()) return;
    const sync = () => {
      void syncAndroidReviewReminder(readReviewPrefs());
    };
    sync();
    return subscribeReviewPrefs(sync);
  }, []);
}
