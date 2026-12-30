/** 记录统计（工作台与成长仪表板）专属文案与模板；并入 COPY，避免 copy.ts 超过 600 行红线。 */

export type StatsPeriodKey = 'morning' | 'afternoon' | 'evening' | 'night';

export const STATS_COPY = {
  statsRecallTitle: '回看',
  statsRecallHint: '只记在本机，不上报、不排行。',
  statsRecallWeek: '本周',
  statsRecallMonth: '本月',
  statsRecallDays: '回顾天数',
  statsRecallNotes: '重读张数',
  statsRecallReplies: '写下的回应',
  statsRecallSteps: '漫步步数',
  statsRecallPractices: '练过的次数',
  statsRecallEmpty: '还没有回看记录。去每日回顾看几张，这里就会留下足迹。',
  statsKicker: '记录工作台',
  statsGrowthTitle: '成长的台阶',
  statsInsightsTitle: '本期观察',
  statsInsightsSub: '数字不只是结果，也是下一次落笔的提示。',
  statsInsightTrend: '月度变化',
  statsInsightRhythm: '记录节律',
  statsInsightTheme: '主题线索',
  statsInsightThemeEmpty: '还没有标签。在正文里写 #标签，就能看见思考的线索。',
  statsTodayAction: '写一条',
  statsFaceWrite: '写',
  statsFaceLook: '看',
  statsFaceGroupLabel: '今日签两面',
  statsTodayLookAction: '去回顾',
  statsTodaySeenEmpty: '今天还没有回看',
  statsTodaySeenDoneBody: '回头看过，也算数。',
  statsTodaySeenEmptyBody: '去每日回顾翻一张旧卡，重遇会记在这里。',
  statsTodayEmptyHeadline: '今天还没有落笔',
  statsTodayEmptyBody: '一句话也算数。此刻写下的，会留给以后的自己。',
  statsTodayDoneBody: '今天已经写过，不必写很多。',
  statsQuestionKicker: '今日一问',
  statsTrendHint: '点击月份柱，切换到那个月',
  statsRhythmHeatTitle: '一周中的 24 小时',
  statsRhythmHeatHint: '颜色越深，那个时段留下的笔记越多。',
  statsHourSummary: '按时段汇总',
  statsWeekdaySummary: '按星期汇总',
  statsDayFilterHint: '点击有记录的日子，查看当天笔记',
  statsLocalNote: '统计按正文与标签即时计算。',
  statsPeriodMorning: '上午',
  statsPeriodAfternoon: '下午',
  statsPeriodEvening: '晚上',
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
  return count > 0 ? `今天已留下 ${count} 条` : STATS_COPY.statsTodayEmptyHeadline;
}

export function statsTodayBody(count: number): string {
  return count > 0 ? STATS_COPY.statsTodayDoneBody : STATS_COPY.statsTodayEmptyBody;
}

export interface StatsLookSummary {
  reviewedNotes: number;
  replies: number;
  walkSteps: number;
  practices: number;
}

export function hasStatsLook(look: StatsLookSummary): boolean {
  return look.reviewedNotes > 0 || look.replies > 0 || look.walkSteps > 0 || look.practices > 0;
}

const lookNum = (n: number): string => Math.max(0, Math.round(n)).toLocaleString('zh-CN');

/** 「看」的一面：按重遇、回应、漫步、练习的顺序点出今天做过的事 */
export function statsTodayLookHeadline(look: StatsLookSummary): string {
  if (look.reviewedNotes > 0) return `今天重遇了 ${lookNum(look.reviewedNotes)} 张旧卡`;
  if (look.replies > 0) return `今天写下 ${lookNum(look.replies)} 条回应`;
  if (look.walkSteps > 0) return `今天漫步了 ${lookNum(look.walkSteps)} 步`;
  if (look.practices > 0) return `今天练了 ${lookNum(look.practices)} 次`;
  return STATS_COPY.statsTodaySeenEmpty;
}

export function statsTodayLookBody(look: StatsLookSummary): string {
  return hasStatsLook(look) ? STATS_COPY.statsTodaySeenDoneBody : STATS_COPY.statsTodaySeenEmptyBody;
}

/** 连续记录从徽章降为一行现状小字；没有连续记录时不必强调 */
export function statsHeroNowText(streak: number): string | null {
  return streak > 0 ? `已连续记录 ${streak.toLocaleString('zh-CN')} 天` : null;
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
  if (days <= 0) return '从第一条笔记开始，台阶就在脚下。';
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
  return `本月 ${current.toLocaleString('zh-CN')} 条`;
}

export function statsMonthPulseText(current: number, previous: number): string {
  if (current === 0 && previous === 0) return '这个月还没有落笔，从今天开始也不晚。';
  if (previous === 0) return `上月没有记录，这个月已经写下 ${current} 条。`;
  if (current === 0) return `上月写下 ${previous} 条，这个月还在等你的第一笔。`;
  const diff = current - previous;
  if (diff === 0) return `与上月持平，都是 ${current} 条。`;
  const pct = Math.round((Math.abs(diff) / previous) * 100);
  return diff > 0
    ? `比上月多写 ${diff} 条（+${pct}%），势头正在往上走。`
    : `比上月少写 ${Math.abs(diff)} 条（-${pct}%）。少一点也没关系，继续写就好。`;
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
  if (period === null || sharePct <= 0) return '多写几条，这里会慢慢显出你的记录节律。';
  const lead = `${statsPeriodLabel(period)}是你最常落笔的时段，占全部记录的 ${sharePct}%。`;
  return weekdayLabel && weekdayCount > 0 ? `${lead}${weekdayLabel}写得最多，共 ${weekdayCount} 条。` : lead;
}

export function statsStreakHeadline(current: number): string {
  return current > 0 ? `连续 ${current} 天` : '从今天开始';
}

export function statsStreakText(current: number, longest: number): string {
  if (current <= 0) {
    return longest > 0 ? `历史最长连续 ${longest} 天。今天写不写，记录都在这里。` : '写下第一条的那天，会被记在这里。';
  }
  if (current >= longest && current > 1) return `当前连续 ${current} 天，也是目前最长的一次。`;
  return longest > 1 ? `当前连续 ${current} 天，历史最长 ${longest} 天。` : '今天是连续的第 1 天。';
}

export function statsTopTagHeadline(name: string): string {
  return `#${name}`;
}

export function statsTopTagText(name: string, count: number, sharePct: number): string {
  return `#${name} 出现 ${count.toLocaleString('zh-CN')} 次，占全部标签的 ${sharePct}%。点开看看这条思考线索。`;
}

export function statsLengthSummaryText(label: string, count: number, sharePct: number): string {
  return count > 0 ? `最常写 ${label}，${count.toLocaleString('zh-CN')} 条，占 ${sharePct}%。` : '还没有可分析的篇幅。';
}

export function statsMonthInsight(
  month: number,
  activeDays: number,
  totalDays: number,
  maxDay: number,
  maxDayCount: number,
): string {
  if (activeDays <= 0) return '';
  const pct = Math.round((activeDays / totalDays) * 100);
  return `本月有 ${activeDays} / ${totalDays} 天留下记录（${pct}%）；${month}月${maxDay}日写得最多，共 ${maxDayCount} 条。`;
}

export function statsHeatInsight(activeDays: number, totalDays: number): string {
  return activeDays > 0 ? `有记录的日子占 ${Math.round((activeDays / totalDays) * 100)}%` : '还没有记录';
}

export function statsRhythmCellTip(weekdayLabel: string, hour: number, count: number): string {
  return `${weekdayLabel} ${hour} 点 · ${count.toLocaleString('zh-CN')} 条`;
}

export function statsDayAction(month: number, day: number, count: number): string {
  return `${month}月${day}日，${count} 条笔记，点击查看当天笔记`;
}

export function statsTrendTip(year: number, month: number, count: number, chars: number): string {
  return `${year}年${month}月 · ${count.toLocaleString('zh-CN')} 条 · ${chars.toLocaleString('zh-CN')} 字`;
}

export function statsTrendAria(year: number, total: number, chars: number): string {
  return `${year} 年每月记录柱状图，共 ${total.toLocaleString('zh-CN')} 条、${chars.toLocaleString('zh-CN')} 字`;
}
