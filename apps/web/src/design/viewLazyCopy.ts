/** 仅供懒加载视图（统计 / 每周回顾 / 冲突 / 主题）引用的文案与模板；不并入首屏 COPY，避免撑大首屏预算。 */

/** 月份短标签（热力刻度等）：12月 */
export function monthLabel(month: number): string {
  return `${month}月`;
}

/** 周一为 0 的星期短标签：周一 … 周日（与 WEEKDAY_SHORT 对应） */
export function weekdayShort(index: number): string {
  return `周${['一', '二', '三', '四', '五', '六', '日'][index] ?? ''}`;
}

/** 统计页年份切换标签：2026年 */
export function statsYearLabel(year: number): string {
  return `${year}年`;
}

/** 冲突 / 主题等子页面返回主时间线 */
export const BACK_TIMELINE_LABEL = '返回时间线';

/** 节律图横轴小时刻度：每 6 小时显示「6点」 */
export function statsHourAxisLabel(hour: number): string {
  return `${hour}点`;
}

/** 趋势图纵轴紧凑数字：1.2千 / 3万（后端仍用完整数字做 tooltip） */
export function statsCompactNumber(value: number): string {
  if (value >= 10000) return `${(value / 10000).toFixed(value >= 100000 ? 0 : 1)}万`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}千`;
  return value.toLocaleString('zh-CN');
}

/** 趋势图有记录月均标线文案 */
export function statsTrendAverageLabel(value: number): string {
  return `有记录月均 ${statsCompactNumber(Math.round(value))}`;
}

/** 回看回路六个入口的统一页头眉题：以认知动作定名，不重复页面标题 */
export const RECALL_KICKERS = {
  review: '日常回看',
  weekly: '每周盘点',
  random: '探索漫步',
  map: '认知鸟瞰',
  learn: '思维工具',
  stats: '记录度量',
} as const;

/** 记录统计页：章节锚点导航与下钻微文案（M69-01，仅懒加载视图引用） */
export const STATS_NAV_COPY = {
  tocLabel: '记录统计章节导航',
  tocNow: '此刻与积累',
  tocTime: '时光轨迹',
  tocRhythm: '记录节律',
  tocTheme: '篇幅与主题',
  longestChip: '最长曾连续',
  unitDayShort: '天',
  tagPanelSub: '点按标签，回到这个话题下的所有笔记',
} as const;
