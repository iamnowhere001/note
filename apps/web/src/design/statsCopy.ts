/** 记录统计（工作台与成长仪表板）专属文案与模板；并入 COPY，避免 copy.ts 超过 600 行红线。 */

export type StatsPeriodKey = 'morning' | 'afternoon' | 'evening' | 'night';

export const STATS_COPY = {
  statsKicker: '记录工作台',
  statsGrowthTitle: '成长的台阶',
  statsInsightsTitle: '本期观察',
  statsInsightsSub: '数字不只是结果，也是下一次落笔的提示。',
  statsInsightTrend: '月度变化',
  statsInsightRhythm: '记录节律',
  statsInsightStreak: '持续的力量',
  statsInsightTheme: '主题线索',
  statsInsightThemeEmpty: '还没有标签。在正文里写 #标签，就能看见思考的线索。',
  statsTodayAction: '写一张',
  statsTodayEmptyHeadline: '今天还没有落笔',
  statsTodayEmptyBody: '一句话也算数。写下此刻，就是新的台阶。',
  statsTodayDoneBody: '今天已经留下痕迹。不必写很多，保持就好。',
  statsQuestionKicker: '今日一问',
  statsTrendHint: '点按月份柱，切换到那个月',
  statsRhythmHeatTitle: '一周中的 24 小时',
  statsRhythmHeatHint: '颜色越深，那个时段留下的卡片越多。',
  statsHourSummary: '按时段汇总',
  statsWeekdaySummary: '按星期汇总',
  statsLengthSummaryTitle: '篇幅轮廓',
  statsDayFilterHint: '点按有记录的日子，查看当天卡片',
  statsLocalNote: '所有统计只在本机即时计算，不联网、不上传。',
  statsPeriodMorning: '上午',
  statsPeriodAfternoon: '午后',
  statsPeriodEvening: '傍晚到睡前',
  statsPeriodNight: '深夜',
  statsMilestoneStart: '起步',
  statsMilestoneWeek: '一周',
  statsMilestoneMonth: '一月',
  statsMilestoneHundred: '百日',
  statsMilestoneYear: '一年',
  statsMilestoneThousand: '千日',
} as const;

const QUESTIONS = [
  '今天哪一刻，让你停下来想了一会儿？',
  '最近有什么事情，悄悄改变了你的看法？',
  '今天学到的一件小事是什么？',
  '如果只留一句话给三个月后的自己，你会写什么？',
] as const;

/** 今日一问：按本地日期轮换，同一天始终一致 */
export function statsDailyQuestion(now: number): string {
  const d = new Date(now);
  const index = Math.abs(d.getMonth() * 31 + d.getDate()) % QUESTIONS.length;
  return QUESTIONS[index]!;
}

export function statsTodayHeadline(count: number): string {
  return count > 0 ? `今天已留下 ${count} 张` : STATS_COPY.statsTodayEmptyHeadline;
}

export function statsTodayBody(count: number, streak: number): string {
  if (count > 0) return streak > 1 ? `连续记录 ${streak} 天，节奏正在延续。` : STATS_COPY.statsTodayDoneBody;
  return streak > 0 ? `写下今天这一笔，连续记录就能续到 ${streak + 1} 天。` : STATS_COPY.statsTodayEmptyBody;
}

export function statsGrowthMilestone(days: number): string {
  if (days === 1) return STATS_COPY.statsMilestoneStart;
  if (days === 7) return STATS_COPY.statsMilestoneWeek;
  if (days === 30) return STATS_COPY.statsMilestoneMonth;
  if (days === 100) return STATS_COPY.statsMilestoneHundred;
  if (days === 365) return STATS_COPY.statsMilestoneYear;
  if (days === 1000) return STATS_COPY.statsMilestoneThousand;
  return `${days} 天`;
}

export function statsGrowthSummary(days: number, nextDays: number | null, remaining: number): string {
  if (days <= 0) return '从第一张卡片开始，台阶就在脚下。';
  if (nextDays === null) return `已记录 ${days.toLocaleString('zh-CN')} 天。千日之后，继续向前。`;
  return `已记录 ${days.toLocaleString('zh-CN')} 天 · 距「${nextDays.toLocaleString('zh-CN')} 天」还差 ${remaining.toLocaleString('zh-CN')} 天`;
}

export function statsGrowthStepAria(days: number, state: 'done' | 'next' | 'todo', remaining: number): string {
  const base = `${days} 天 · ${statsGrowthMilestone(days)}`;
  if (state === 'done') return `已抵达：${base}`;
  if (state === 'next') return `下一阶：${base}，还差 ${remaining} 天`;
  return `未抵达：${base}`;
}

export function statsMonthPulseHeadline(current: number): string {
  return `本月 ${current.toLocaleString('zh-CN')} 张`;
}

export function statsMonthPulseText(current: number, previous: number): string {
  if (current === 0 && previous === 0) return '这个月还没有落笔，从今天开始也不晚。';
  if (previous === 0) return `上月没有记录，这个月已经写下 ${current} 张。`;
  if (current === 0) return `上月写下 ${previous} 张，这个月还在等你的第一笔。`;
  const diff = current - previous;
  if (diff === 0) return `与上月持平，都是 ${current} 张。`;
  const pct = Math.round((Math.abs(diff) / previous) * 100);
  return diff > 0
    ? `比上月多写 ${diff} 张（+${pct}%），势头正在往上走。`
    : `比上月少写 ${Math.abs(diff)} 张（-${pct}%）。少一点也没关系，继续写就好。`;
}

export function statsPeriodLabel(key: StatsPeriodKey): string {
  switch (key) {
    case 'morning':
      return STATS_COPY.statsPeriodMorning;
    case 'afternoon':
      return STATS_COPY.statsPeriodAfternoon;
    case 'evening':
      return STATS_COPY.statsPeriodEvening;
    case 'night':
      return STATS_COPY.statsPeriodNight;
  }
}

export function statsRhythmHeadline(hour: number | null, count: number): string {
  return hour !== null && count > 0 ? `最常在 ${hour} 点` : '节律正在形成';
}

export function statsRhythmText(
  period: StatsPeriodKey | null,
  sharePct: number,
  weekdayLabel: string | null,
  weekdayCount: number,
): string {
  if (period === null || sharePct <= 0) return '多写几张，这里会慢慢显出你的记录节律。';
  const lead = `${statsPeriodLabel(period)}是你最常落笔的时段，占全部记录的 ${sharePct}%。`;
  return weekdayLabel && weekdayCount > 0 ? `${lead}${weekdayLabel}写得最多，共 ${weekdayCount} 张。` : lead;
}

export function statsStreakHeadline(current: number): string {
  return current > 0 ? `连续 ${current} 天` : '从今天开始';
}

export function statsStreakText(current: number, longest: number): string {
  if (current <= 0) {
    return longest > 0
      ? `历史最长连续 ${longest} 天。今天写下一张，就重新起步。`
      : '写下第一张，连续记录就从今天开始。';
  }
  if (current >= longest && current > 1) return '已经追平或刷新了你的最长纪录，让这份节奏继续。';
  if (longest <= 1) return '新的开始。明天再写一张，就有了两天的台阶。';
  return `距离你的最长纪录 ${longest} 天，还差 ${longest - current} 天。`;
}

export function statsTopTagHeadline(name: string): string {
  return `#${name}`;
}

export function statsTopTagText(name: string, count: number, sharePct: number): string {
  return `#${name} 出现 ${count.toLocaleString('zh-CN')} 次，占全部标签的 ${sharePct}%。点开看看这条思考线索。`;
}

export function statsLengthSummaryText(label: string, count: number, sharePct: number): string {
  return count > 0 ? `最常写 ${label}，${count} 张，占 ${sharePct}%。` : '还没有可分析的篇幅。';
}

export function statsMonthInsight(month: number, activeDays: number, totalDays: number, maxDay: number, maxDayCount: number): string {
  if (activeDays <= 0) return '';
  const pct = Math.round((activeDays / totalDays) * 100);
  return `本月有 ${activeDays} / ${totalDays} 天留下记录（${pct}%）；${month}月${maxDay}日写得最多，共 ${maxDayCount} 张。`;
}

export function statsHeatInsight(activeDays: number, totalDays: number): string {
  return activeDays > 0 ? `有记录的日子占 ${Math.round((activeDays / totalDays) * 100)}%` : '还没有记录';
}

export function statsRhythmCellTip(weekdayLabel: string, hour: number, count: number): string {
  return `${weekdayLabel} ${hour} 点 · ${count.toLocaleString('zh-CN')} 张`;
}

export function statsDayAction(month: number, day: number, count: number): string {
  return `${month}月${day}日，${count} 张卡片，点按查看当天卡片`;
}

export function statsTrendTip(year: number, month: number, count: number, chars: number): string {
  return `${year}年${month}月 · ${count.toLocaleString('zh-CN')} 张 · ${chars.toLocaleString('zh-CN')} 字`;
}

export function statsTrendAria(year: number, total: number, chars: number): string {
  return `${year} 年每月记录柱状图，共 ${total.toLocaleString('zh-CN')} 张、${chars.toLocaleString('zh-CN')} 字`;
}
