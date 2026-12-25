/** ECharts 运行时按需加载（M95-03）：echarts 内核与图表注册独立成分块，首次进入统计页首帧后才按需取。 */
import type * as EChartsCore from 'echarts/core';

let pending: Promise<typeof EChartsCore> | null = null;

export function loadECharts(): Promise<typeof EChartsCore> {
  if (!pending) {
    pending = import('./echartsCore.ts')
      .then((m) => m.echarts)
      .catch((err: unknown) => {
        pending = null;
        throw err;
      });
  }
  return pending;
}