/** 每周回顾的文案模板（由 copy.ts 统一再导出；纯函数，不反向引用 COPY）。 */

export function weeklySubtitle(weekLabel: string, relative?: string): string {
  return `${weekLabel} · 周一至周日${relative ? ` · ${relative}` : ''}`;
}

/** 周相对标签：本周 / 上周 / N 周前 */
export function weeklyRelativeLabel(weeksAgo: number): string {
  if (weeksAgo <= 0) return '本周';
  if (weeksAgo === 1) return '上周';
  return `${weeksAgo} 周前`;
}

export function weeklyHeatSummary(activeDays: number): string {
  return `这一周有 ${activeDays} 天记录了笔记`;
}

export function conflictCreatedAt(time: string): string {
  return `副本产生于 ${time}`;
}

export function conflictImageCount(count: number): string {
  return `图片 ${count} 张`;
}

export function conflictGroupLabel(count: number): string {
  return `${count} 组冲突待处理`;
}

export function weeklyPicksHint(noteCount: number): string {
  if (noteCount <= 3) return `这一周的 ${noteCount} 条笔记`;
  return `从这一周 ${noteCount} 条笔记里抽 3 条重读`;
}

/** 本周回看足迹：来自本机回看事件账本（ADR-0039），只统计明确看过的旧笔记 */
export function weeklyReviewedLine(count: number): string {
  return `本周你重新看回了 ${count} 张笔记`;
}

export function weeklyAllTab(noteCount: number): string {
  return `全部 ${noteCount} 条`;
}

export function weeklyAllHint(noteCount: number): string {
  return `这一周写下的 ${noteCount} 条笔记，按时间倒序`;
}

export function weeklyDayCount(count: number): string {
  return `${count} 条笔记`;
}

export function weeklyNotesHint(previousCount: number, isCurrent = true): string {
  const scope = isCurrent ? '上周' : '前一周';
  return previousCount > 0 ? `${scope} ${previousCount} 条` : `${scope}没有记录`;
}

export function weeklyCharsHint(avgChars: number): string {
  return `平均每条 ${avgChars.toLocaleString('zh-CN')} 字`;
}

export function weeklyPeakDayHint(weekday: string, count: number): string {
  return `最多 ${weekday} · ${count} 条`;
}

export function weeklyTopTagHint(name: string): string {
  return `最常用 #${name}`;
}

/** 周记首句：把活跃天数与写得最多的一天写成一句人话（不出现连续/坚持类施压词） */
export function weeklyStory(activeDays: number, peakWeekday: string | null): string {
  if (activeDays <= 0) return '这一周还没有动笔。';
  if (activeDays >= 7) {
    return peakWeekday ? `这一周，你每天都动笔，${peakWeekday}写得最多。` : '这一周，你每天都动笔。';
  }
  if (activeDays === 1) return peakWeekday ? `这一周，你在${peakWeekday}动了笔。` : '这一周，你动了一次笔。';
  return peakWeekday ? `这一周，你在 ${activeDays} 天里动笔，${peakWeekday}写得最多。` : `这一周，你在 ${activeDays} 天里动笔。`;
}

/** 留白日的温和提示（只在确实有过去的日子没写时出现） */
export function weeklyRestNote(restDays: number): string {
  return restDays === 1 ? '另一天留白，也没关系。' : `另外 ${restDays} 天留白，也没关系。`;
}

/** 周签（日历撕页）月栏：12月 */
export function weeklySlipMonth(month: number): string {
  return `${month}月`;
}

/** 周签尾注：同月只写日（—20），跨月带月份（—1.3） */
export function weeklySlipEnd(crossMonth: boolean, month: number, day: number): string {
  return crossMonth ? `—${month}.${day}` : `—${day}`;
}

export function weeklyTagsMeta(total: number, shown: number): string {
  return total > shown ? `共 ${total} 个标签，显示前 ${shown} 个` : `共 ${total} 个标签`;
}

export function weeklyPickerLabel(relative: string): string {
  return `选择周：${relative}`;
}

export function weeklyPickerMeta(relative: string, count: number): string {
  return `${relative} · ${count > 0 ? `${count} 条` : '没有笔记'}`;
}

export function weeklyDayLabel(date: string, weekday: string, count: number): string {
  return `${date} ${weekday} · ${count > 0 ? weeklyDayCount(count) : '没有记录'}`;
}

export function weeklyDayFutureLabel(date: string, weekday: string): string {
  return `${date} ${weekday} · 还没到`;
}

export function weeklyDayAction(date: string, weekday: string): string {
  return `${date} ${weekday}，点按查看当天笔记`;
}
