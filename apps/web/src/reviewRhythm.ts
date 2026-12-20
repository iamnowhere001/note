/** 回顾节律的 Web 侧装配（M7-02）：按偏好选择 M6 原算法或节律算法，并在展示后记录已回顾 */
import { selectDailyReview, selectRhythmicReview } from '@note/core';
import { readReviewedDates, type PrefsStorage, type ReviewPrefs } from './reviewPrefs.ts';

export interface ReviewPickInput {
  now: number;
  minAgeDays: number;
  count: number;
  userId: string;
  salt: number;
  date: string;
}

/** prefs.rhythm 关闭时与 M6 完全一致（直接走 selectDailyReview）；开启时读取设备本地的已回顾日期叠加节律 */
export function pickReviewIds(
  candidates: Array<{ id: string; createdAt: number }>,
  opts: ReviewPickInput,
  prefs: Pick<ReviewPrefs, 'rhythm'>,
  storage?: PrefsStorage | null,
): string[] {
  if (!prefs.rhythm) return selectDailyReview(candidates, opts);
  return selectRhythmicReview(candidates, opts, { reviewedDates: readReviewedDates(storage) });
}
