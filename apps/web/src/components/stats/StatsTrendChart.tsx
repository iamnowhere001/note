/** 月度趋势图：ECharts 渐变柱 + 有记录月均线，点按月份切换月度记录。 */
import { useMemo } from 'react';
import type { EChartsCoreOption } from 'echarts/core';
import { statsTrendAria, statsTrendTip } from '../../design/statsCopy.ts';
import type { SeriesBucket } from '../../domain/notes/stats.ts';
import { EChart } from './EChart.tsx';
import { alpha, useChartPalette } from './chartTheme.ts';

function compactNumber(value: number): string {
  if (value >= 10000) return `${(value / 10000).toFixed(value >= 100000 ? 0 : 1)}万`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}千`;
  return value.toLocaleString('zh-CN');
}

interface Props {
  year: number;
  buckets: SeriesBucket[];
  metric: 'count' | 'chars';
  selectedKey: string;
  onSelect: (key: string) => void;
}

interface TooltipParam {
  dataIndex?: number;
}

export function StatsTrendChart({ year, buckets, metric, selectedKey, onSelect }: Props) {
  const palette = useChartPalette();

  const option = useMemo<EChartsCoreOption>(() => {
    const values = buckets.map((b) => (metric === 'count' ? b.count : b.chars));
    const activeMonths = values.filter((v) => v > 0).length;
    const total = values.reduce((sum, v) => sum + v, 0);
    const average = activeMonths > 0 ? total / activeMonths : 0;
    const ariaText = statsTrendAria(
      year,
      buckets.reduce((sum, b) => sum + b.count, 0),
      buckets.reduce((sum, b) => sum + b.chars, 0),
    );
    return {
      animationDuration: 520,
      animationEasing: 'cubicOut',
      grid: { left: 4, right: 14, top: 26, bottom: 4, containLabel: true },
      aria: { enabled: true, label: { description: ariaText } },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'line', lineStyle: { color: alpha(palette.accent, 0.34), width: 1, type: 'dashed' } },
        confine: true,
        backgroundColor: palette.surface,
        borderColor: palette.line,
        borderWidth: 1,
        padding: [10, 12],
        textStyle: { color: palette.ink, fontSize: 12, fontFamily: palette.fontSans },
        extraCssText: 'border-radius: 12px;',
        formatter: (params: TooltipParam | TooltipParam[]) => {
          const first = Array.isArray(params) ? params[0] : params;
          const bucket = buckets[first?.dataIndex ?? -1];
          if (!bucket) return '';
          return statsTrendTip(year, Number(bucket.key.slice(5, 7)), bucket.count, bucket.chars);
        },
      },
      xAxis: {
        type: 'category',
        data: buckets.map((b) => b.label),
        axisLine: { lineStyle: { color: palette.line } },
        axisTick: { show: false },
        axisLabel: { color: palette.inkMuted, fontSize: 11, fontFamily: palette.fontSans, margin: 10 },
      },
      yAxis: {
        type: 'value',
        splitNumber: 3,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: palette.inkMuted,
          fontSize: 10,
          fontFamily: palette.fontSans,
          formatter: (value: number) => (value > 0 ? compactNumber(value) : ''),
        },
        splitLine: { lineStyle: { color: palette.line, type: 'dashed' } },
      },
      series: [
        {
          type: 'bar',
          data: values.map((value, index) => {
            const selected = buckets[index]?.key === selectedKey;
            return {
              value,
              itemStyle: {
                borderRadius: [7, 7, 3, 3],
                color: selected
                  ? {
                      type: 'linear',
                      x: 0,
                      y: 0,
                      x2: 0,
                      y2: 1,
                      colorStops: [
                        { offset: 0, color: palette.accent },
                        { offset: 1, color: alpha(palette.accent, 0.62) },
                      ],
                    }
                  : {
                      type: 'linear',
                      x: 0,
                      y: 0,
                      x2: 0,
                      y2: 1,
                      colorStops: [
                        { offset: 0, color: alpha(palette.accent, 0.42) },
                        { offset: 1, color: alpha(palette.accent, 0.16) },
                      ],
                    },
              },
            };
          }),
          barWidth: '44%',
          showBackground: true,
          backgroundStyle: { color: alpha(palette.panel, 0.55), borderRadius: [7, 7, 3, 3] },
          emphasis: { itemStyle: { color: palette.accentHover } },
          markLine:
            activeMonths > 1 && average > 0
              ? {
                  silent: true,
                  symbol: 'none',
                  lineStyle: { color: alpha(palette.accent, 0.6), type: 'dashed', width: 1 },
                  label: {
                    show: true,
                    position: 'insideEndTop',
                    color: palette.inkMuted,
                    fontSize: 10,
                    fontFamily: palette.fontSans,
                    formatter: `有记录月均 ${compactNumber(Math.round(average))}`,
                  },
                  data: [{ yAxis: average }],
                }
              : undefined,
        },
      ],
    };
  }, [buckets, metric, palette, selectedKey, year]);

  const ariaLabel = statsTrendAria(
    year,
    buckets.reduce((sum, b) => sum + b.count, 0),
    buckets.reduce((sum, b) => sum + b.chars, 0),
  );

  return (
    <EChart
      option={option}
      ariaLabel={ariaLabel}
      className="stats-chart stats-chart-trend"
      onItemClick={(params) => {
        const bucket = buckets[params.dataIndex ?? -1];
        if (bucket) onSelect(bucket.key);
      }}
    />
  );
}
