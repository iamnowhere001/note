/** 卡片时间文案（M187-01）：Android 壳按日签精简（当天只给 HH:mm、同年 MM-DD HH:mm），桌面与 Web 维持完整 YYYY-MM-DD HH:mm */
import { isAndroidShell } from '../../app/runtime.ts';
import { formatCardTime, formatCardTimeCompact } from '../../domain/notes/view.ts';

export function cardTimeText(ts: number, now: number): string {
  return isAndroidShell() ? formatCardTimeCompact(ts, now) : formatCardTime(ts);
}
