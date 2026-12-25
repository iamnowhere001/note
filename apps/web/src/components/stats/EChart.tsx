/** ECharts 轻量封装（M95-03）：运行期动态加载 ECharts，图表进入视口（提前 240px）才初始化；容器尺寸变化自适应，卸载时释放画布。 */
import { useEffect, useRef } from 'react';
import type { ECharts, EChartsCoreOption } from 'echarts/core';
import { loadECharts } from './echartsRuntime.ts';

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
  const optionRef = useRef(option);
  clickRef.current = onItemClick;
  optionRef.current = option;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let teardown: (() => void) | null = null;

    const init = () => {
      if (disposed) return;
      void loadECharts()
        .then((echarts) => {
          if (disposed || !hostRef.current) return;
          const chart = echarts.init(host, undefined, { renderer: 'canvas' });
          chartRef.current = chart;
          chart.setOption(optionRef.current, { notMerge: true });
          chart.on('click', (params) => clickRef.current?.(params as ChartClickParams));
          const resize = () => chart.resize();
          const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
          observer?.observe(host);
          window.addEventListener('resize', resize);
          teardown = () => {
            observer?.disconnect();
            window.removeEventListener('resize', resize);
            chart.dispose();
            if (chartRef.current === chart) chartRef.current = null;
          };
        })
        .catch(() => {
          // 图表模块加载失败：保留空容器（aria-label 仍在），统计页其余内容不受影响
          host.dataset.chartState = 'failed';
        });
    };

    if (typeof IntersectionObserver !== 'function') {
      init();
    } else {
      const io = new IntersectionObserver(
        (entries) => {
          if (!entries.some((e) => e.isIntersecting)) return;
          io.disconnect();
          init();
        },
        { rootMargin: '240px 0px' },
      );
      io.observe(host);
      teardown = () => io.disconnect();
    }

    return () => {
      disposed = true;
      teardown?.();
      teardown = null;
    };
  }, []);

  useEffect(() => {
    chartRef.current?.setOption(option, { notMerge: true });
  }, [option]);

  return <div ref={hostRef} className={className} role="img" aria-label={ariaLabel} />;
}