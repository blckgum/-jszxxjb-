// Self-host the ECharts modules for publication statistics. No UI or theme overrides.
import { use } from "echarts/core";
import { PieChart, BarChart } from "echarts/charts";
import { GridComponent, TooltipComponent, LegendComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";

use([PieChart, BarChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer]);
export { init, dispose, getInstanceByDom, version } from "echarts/core";
