/**
 * UI 体验机检（Q2，pnpm ui:audit）纯函数库：路由解析与检查结果分级。
 * 机检只覆盖可判定的部分（axe serious/critical、横向溢出、命中区提示、reduced-motion 提示）；主观项仍看截图自评。
 */
export const ROUTE_ALIASES = {
  home: '#/',
  search: '#/search',
  settings: '#/settings',
  stats: '#/stats',
  weekly: '#/weekly',
  review: '#/review',
  trash: '#/trash',
  map: '#/map',
  random: '#/random',
  walk: '#/random',
  learn: '#/learn',
  tags: '#/tags',
};

/** 解析命令行路由：别名 / 原始 #/ 路径；未知返回 null */
export function resolveRoute(input) {
  if (typeof input !== 'string' || input.trim() === '') return null;
  const raw = input.trim();
  if (ROUTE_ALIASES[raw]) return ROUTE_ALIASES[raw];
  if (raw.startsWith('#/')) return raw;
  return null;
}

/**
 * 汇总单个视口的检查结果：axe serious/critical 与横向溢出算错误；命中区 / 动画算提示。
 * @param {{ axe: Array<{ id: string, impact?: string | null, nodes?: number }>, overflow: number, smallTargets: number, animations: number }} input
 */
export function summarizeAudit({ axe, overflow, smallTargets, animations }) {
  const errors = [];
  const warnings = [];
  for (const v of axe) {
    if (v.impact === 'serious' || v.impact === 'critical')
      errors.push(`axe ${v.id}（${v.impact}，${v.nodes ?? 0} 处）`);
  }
  if (overflow > 1) errors.push(`横向溢出 ${overflow}px`);
  if (smallTargets > 0) warnings.push(`命中区 < 44px：${smallTargets} 个`);
  if (animations > 0) warnings.push(`reduced-motion 下仍有 ${animations} 个动画在跑`);
  return { ok: errors.length === 0, errors, warnings };
}

/** 解析 CLI 参数：--list 只打印路由；其余非 -- 参数为路由；默认 home */
export function parseCliArgs(argv) {
  const listOnly = argv.includes('--list');
  const picked = argv.filter((a) => !a.startsWith('--'));
  const inputs = picked.length > 0 ? picked : ['home'];
  const routes = [];
  const unknown = [];
  for (const input of inputs) {
    const route = resolveRoute(input);
    if (route === null) unknown.push(input);
    else routes.push({ name: input, route });
  }
  return { listOnly, routes, unknown };
}
