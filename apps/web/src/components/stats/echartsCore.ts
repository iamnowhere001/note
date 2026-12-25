/** ECharts 注册模块（仅由 echartsRuntime 动态导入，M95-03）：柱状/折线/热力图 + 栅格/提示/标注线/无障碍/视觉映射 + Canvas 渲染器。 */
import * as echarts from 'echarts/core';
import { BarChart, HeatmapChart } from 'echarts/charts';
import { AriaComponent, GridComponent, MarkLineComponent, TooltipComponent, VisualMapComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([BarChart, HeatmapChart, GridComponent, TooltipComponent, MarkLineComponent, AriaComponent, VisualMapComponent, CanvasRenderer]);

export { echarts };