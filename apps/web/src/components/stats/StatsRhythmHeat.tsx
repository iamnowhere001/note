/** 记录生物钟：一周 × 24 小时热力矩阵（ECharts），悬停读出某个时段的笔记数。 */
import { useMemo } from 'react';
import type { EChartsCoreOption } from 'echarts/core';
import { COPY, statsRhythmCellTip } from '../../design/copy.ts';
import { statsHourAxisLabel, weekdayShort } from '../../design/viewLazyCopy.ts';
import { alpha, useChartPalette } from './chartTheme.ts';
import { EChart } from './EChart.tsx';

const WEEK_ROWS = Array.from({ length: 7 }, (_, i) => weekdayShort(i));

interface Props {
  matrix: number[][];
}

interface TooltipParam {
  value?: unknown;
}

export function StatsRhythmHeat({ matrix }: Props) {
  const palette = useChartPalette();

  const option = useMemo<EChartsCoreOption>(() => {
    const max = Math.max(1, ...matrix.flat());
    const data: Array<[number, number, number]> = [];
    for (let row = 0; row < 7; row += 1) {
      for (let hour = 0; hour < 24; hour += 1) {
        data.push([hour, row, matrix[row]?.[hour] ?? 0]);
      }
    }
    return {
      animationDuration: 420,
      grid: { left: 2, right: 8, top: 4, bottom: 2, containLabel: true },
      visualMap: {
        show: false,
        min: 0,
        max,
        dimension: 2,
        inRange: {
          color: [alpha(palette.line, 0.55), alpha(palette.accent, 0.26), palette.accent],
        },
      },
      tooltip: {
        trigger: 'item',
        confine: true,
        backgroundColor: palette.surface,
        borderColor: palette.line,
        borderWidth: 1,
        padding: [8, 11],
        textStyle: { color: palette.ink, fontSize: 12, fontFamily: palette.fontSans },
        extraCssText: 'border-radius: 10px;',
        formatter: (params: TooltipParam) => {
          const value = Array.isArray(params.value) ? params.value : [];
          const hour = Number(value[0] ?? 0);
          const row = Number(value[1] ?? 0);
          const count = Number(value[2] ?? 0);
          return statsRhythmCellTip(WEEK_ROWS[row] ?? '', hour, count);
        },
      },
      xAxis: {
        type: 'category',
        data: Array.from({ length: 24 }, (_, hour) => String(hour)),
        axisLine: { show: false },
        axisTick: { show: false },
        splitArea: { show: false },
        axisLabel: {
          color: palette.inkMuted,
          fontSize: 10,
          fontFamily: palette.fontSans,
          interval: 0,
          formatter: (value: string) => (Number(value) % 6 === 0 ? statsHourAxisLabel(Number(value)) : ''),
        },
      },
      yAxis: {
        type: 'category',
        data: WEEK_ROWS,
        inverse: true,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: palette.inkMuted, fontSize: 10.5, fontFamily: palette.fontSans, margin: 8 },
      },
      series: [
        {
          type: 'heatmap',
          data,
          itemStyle: { borderColor: palette.surface, borderWidth: 2, borderRadius: 3 },
          emphasis: { itemStyle: { borderColor: palette.ink, borderWidth: 1 } },
        },
      ],
    };
  }, [matrix, palette]);

  return <EChart option={option} ariaLabel={COPY.statsRhythmHeatTitle} className="stats-chart stats-chart-rhythm" />;
}
