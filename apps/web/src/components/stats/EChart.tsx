/** ECharts 轻量封装：按需注册柱状/折线/热力图，容器尺寸变化自适应，卸载时释放画布。 */
import { useEffect, useRef } from 'react';
import * as echarts from 'echarts/core';
import type { ECharts, EChartsCoreOption } from 'echarts/core';
import { BarChart, HeatmapChart } from 'echarts/charts';
import { AriaComponent, GridComponent, MarkLineComponent, TooltipComponent, VisualMapComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([BarChart, HeatmapChart, GridComponent, TooltipComponent, MarkLineComponent, AriaComponent, VisualMapComponent, CanvasRenderer]);

export interface ChartClickParams {
  dataIndex?: number;
  name?: string;
}

interface Props {
  option: EChartsCoreOption;
  ariaLabel: string;
  className?: string;
  onItemClick?: (params: ChartClickParams) => void;
}

export function EChart({ option, ariaLabel, className, onItemClick }: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<ECharts | null>(null);
  const clickRef = useRef(onItemClick);
  clickRef.current = onItemClick;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const chart = echarts.init(host, undefined, { renderer: 'canvas' });
    chartRef.current = chart;
    chart.on('click', (params) => clickRef.current?.(params as ChartClickParams));
    const resize = () => chart.resize();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    observer?.observe(host);
    window.addEventListener('resize', resize);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', resize);
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    chartRef.current?.setOption(option, { notMerge: true });
  }, [option]);

  return <div ref={hostRef} className={className} role="img" aria-label={ariaLabel} />;
}
