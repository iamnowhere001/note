import { describe, expect, it } from 'vitest';
import {
  statsDailyQuestion,
  statsDayAction,
  statsGrowthMilestone,
  statsGrowthStepAria,
  statsGrowthSummary,
  statsHeatInsight,
  statsLengthSummaryText,
  statsMonthInsight,
  statsMonthPulseHeadline,
  statsMonthPulseText,
  statsPeriodLabel,
  statsRhythmCellTip,
  statsRhythmHeadline,
  statsRhythmText,
  statsStreakHeadline,
  statsStreakText,
  statsTodayBody,
  statsTodayHeadline,
  statsTopTagHeadline,
  statsTopTagText,
  statsTrendAria,
  statsTrendTip,
} from './statsCopy.ts';

describe('记录统计文案模板', () => {
  it('今日文案区分已记录与未落笔，连续天数会给出续接提示', () => {
    expect(statsTodayHeadline(0)).toBe('今天还没有落笔');
    expect(statsTodayHeadline(3)).toBe('今天已留下 3 张');
    expect(statsTodayBody(0, 0)).toBe('一句话也算数。写下此刻，就是新的台阶。');
    expect(statsTodayBody(0, 8)).toBe('写下今天这一笔，连续记录就能续到 9 天。');
    expect(statsTodayBody(2, 9)).toBe('连续记录 9 天，节奏正在延续。');
    expect(statsTodayBody(1, 1)).toBe('今天已经留下痕迹。不必写很多，保持就好。');
  });

  it('今日一问按日期轮换且同一天稳定', () => {
    const a = statsDailyQuestion(new Date(2026, 11, 22, 9).getTime());
    const b = statsDailyQuestion(new Date(2026, 11, 22, 23).getTime());
    const c = statsDailyQuestion(new Date(2026, 11, 23, 9).getTime());
    expect(a).toBe(b);
    expect(a.length).toBeGreaterThan(6);
    expect(c.length).toBeGreaterThan(6);
  });

  it('成长台阶文案说明里程碑、下一阶与剩余天数', () => {
    expect(statsGrowthMilestone(1)).toBe('起步');
    expect(statsGrowthMilestone(365)).toBe('一年');
    expect(statsGrowthMilestone(1000)).toBe('千日');
    expect(statsGrowthSummary(0, 1, 1)).toBe('从第一张卡片开始，台阶就在脚下。');
    expect(statsGrowthSummary(654, 1000, 346)).toBe('已记录 654 天 · 距「1,000 天」还差 346 天');
    expect(statsGrowthSummary(1200, null, 0)).toBe('已记录 1,200 天。千日之后，继续向前。');
    expect(statsGrowthStepAria(30, 'done', 0)).toBe('已抵达：30 天 · 一月');
    expect(statsGrowthStepAria(100, 'next', 70)).toBe('下一阶：100 天 · 百日，还差 70 天');
    expect(statsGrowthStepAria(365, 'todo', 0)).toBe('未抵达：365 天 · 一年');
  });

  it('月度变化文案覆盖无记录、首月、持平与增减', () => {
    expect(statsMonthPulseHeadline(112)).toBe('本月 112 张');
    expect(statsMonthPulseText(0, 0)).toBe('这个月还没有落笔，从今天开始也不晚。');
    expect(statsMonthPulseText(12, 0)).toBe('上月没有记录，这个月已经写下 12 张。');
    expect(statsMonthPulseText(0, 12)).toBe('上月写下 12 张，这个月还在等你的第一笔。');
    expect(statsMonthPulseText(10, 10)).toBe('与上月持平，都是 10 张。');
    expect(statsMonthPulseText(12, 10)).toBe('比上月多写 2 张（+20%），势头正在往上走。');
    expect(statsMonthPulseText(8, 10)).toBe('比上月少写 2 张（-20%）。少一点也没关系，继续写就好。');
  });

  it('节律、连续、主题与篇幅文案说人话', () => {
    expect(statsPeriodLabel('morning')).toBe('上午');
    expect(statsPeriodLabel('night')).toBe('深夜');
    expect(statsRhythmHeadline(21, 30)).toBe('最常在 21 点');
    expect(statsRhythmHeadline(null, 0)).toBe('节律正在形成');
    expect(statsRhythmText('night', 38, '周三', 12)).toBe('深夜是你最常落笔的时段，占全部记录的 38%。周三写得最多，共 12 张。');
    expect(statsRhythmText(null, 0, null, 0)).toBe('多写几张，这里会慢慢显出你的记录节律。');
    expect(statsStreakHeadline(9)).toBe('连续 9 天');
    expect(statsStreakHeadline(0)).toBe('从今天开始');
    expect(statsStreakText(0, 63)).toBe('历史最长连续 63 天。今天写下一张，就重新起步。');
    expect(statsStreakText(0, 0)).toBe('写下第一张，连续记录就从今天开始。');
    expect(statsStreakText(9, 63)).toBe('距离你的最长纪录 63 天，还差 54 天。');
    expect(statsStreakText(9, 9)).toBe('已经追平或刷新了你的最长纪录，让这份节奏继续。');
    expect(statsStreakText(1, 1)).toBe('新的开始。明天再写一张，就有了两天的台阶。');
    expect(statsTopTagHeadline('清晰思考')).toBe('#清晰思考');
    expect(statsTopTagText('清晰思考', 207, 16)).toBe('#清晰思考 出现 207 次，占全部标签的 16%。点开看看这条思考线索。');
    expect(statsLengthSummaryText('151–300 字', 2452, 48)).toBe('最常写 151–300 字，2452 张，占 48%。');
    expect(statsLengthSummaryText('151–300 字', 0, 0)).toBe('还没有可分析的篇幅。');
  });

  it('月度、热力、图表提示与 aria 文案', () => {
    expect(statsMonthInsight(12, 17, 31, 12, 8)).toBe('本月有 17 / 31 天留下记录（55%）；12月12日写得最多，共 8 张。');
    expect(statsMonthInsight(12, 0, 31, 0, 0)).toBe('');
    expect(statsHeatInsight(198, 365)).toBe('有记录的日子占 54%');
    expect(statsHeatInsight(0, 365)).toBe('还没有记录');
    expect(statsRhythmCellTip('周三', 22, 5)).toBe('周三 22 点 · 5 张');
    expect(statsDayAction(12, 18, 5)).toBe('12月18日，5 张卡片，点按查看当天卡片');
    expect(statsTrendTip(2026, 12, 112, 30451)).toBe('2026年12月 · 112 张 · 30,451 字');
    expect(statsTrendAria(2026, 1005, 273846)).toBe('2026 年每月记录柱状图，共 1,005 张、273,846 字');
  });
});
