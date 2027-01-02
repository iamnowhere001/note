/** 卡片时间文案（M192-01）：全端统一按规格 v3.0 §3.4 精简——当天只给 HH:mm，同年 MM-DD HH:mm，跨年保留完整日期；悬停仍是完整日期 */
import { formatCardTimeCompact } from '../../domain/notes/view.ts';

export function cardTimeText(ts: number, now: number): string {
  return formatCardTimeCompact(ts, now);
}
