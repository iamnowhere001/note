/**
 * 截图场景按改动自动选择（pnpm screenshot --changed）纯函数库：
 * 由 git diff 的文件列表映射到相关截图场景（场景名与 scripts/screenshot.mjs 的 ALL 一致）。
 * 规则保守：tokens / 基础样式标 broad 并给代表页；未映射的 web 路径进 unmapped 提示手动指定。
 * 规则见 docs/architecture/task-execution-flow.md §4。
 */

const RULES = [
  {
    name: 'tokens',
    test: /^apps\/web\/src\/(design\/tokens\.ts|styles\/(tokens|foundation|base|page|views|cards|overlays|layout-responsive|desktop|touch|utilities)\.css)$/,
    scenarios: ['home', 'settings', 'menu', 'tag', 'search'],
    broad: true,
  },
  {
    name: 'settings',
    test: /^apps\/web\/src\/(views\/SettingsView|components\/settings\/|styles\/(settings|smartSettings)|design\/(settingsCopy|networkCopy|accountSecurityCopy|transferCopy|platformCopy))/,
    scenarios: ['settings', 'smart', 'network', 'transfer', 'storage', 'changelog'],
  },
  {
    name: 'home',
    test: /^apps\/web\/src\/(views\/HomeView|styles\/(composer|sidebar|nav-groups)|design\/(homeCopy|composerCopy|copy\.ts))/,
    scenarios: ['home', 'menu', 'search'],
  },
  {
    name: 'tag',
    test: /^apps\/web\/src\/(views\/TagView|styles\/tagsort|design\/(categoryCopy|tagDeleteCopy))/,
    scenarios: ['tag', 'tagsort'],
  },
  {
    name: 'stats',
    test: /^apps\/web\/src\/(views\/StatsView|styles\/(stats|stats-look))/,
    scenarios: ['stats'],
  },
  {
    name: 'weekly',
    test: /^apps\/web\/src\/(views\/WeeklyView|styles\/weekly-page)/,
    scenarios: ['weekly'],
  },
  {
    name: 'review',
    test: /^apps\/web\/src\/(views\/ReviewView|styles\/review\.css|design\/recallCopy)/,
    scenarios: ['review'],
  },
  {
    name: 'walk',
    test: /^apps\/web\/src\/(views\/RandomView|styles\/walk\.css|domain\/walk\/|design\/walkCopy)/,
    scenarios: ['random', 'walk', 'walk-summary', 'walk-drift'],
  },
  {
    name: 'map',
    test: /^apps\/web\/src\/(views\/(CognitiveMapView|RelatedDialog)|styles\/map|design\/mapCopy)/,
    scenarios: ['map', 'map-detail', 'related'],
  },
  {
    name: 'learn',
    test: /^apps\/web\/src\/(views\/LearnView|styles\/(learn|atlas-|tools|worldview)|design\/learn)/,
    scenarios: [
      'learn',
      'learn-map',
      'learn-lesson',
      'tool-page',
      'diji',
      'deep-growth',
      'deep-decision',
      'deep-learning',
      'deep-money',
      'deep-society',
      'deep-leader',
      'deep-evolution',
      'deep-meta',
    ],
  },
  {
    name: 'trash',
    test: /^apps\/web\/src\/(components|views|design)\/.*[Tt]rash/,
    scenarios: ['trash', 'trash-menu', 'trash-clear'],
  },
  {
    name: 'search',
    test: /^apps\/web\/src\/(views\/Search|components\/search\/|styles\/search-recovery)/,
    scenarios: ['search'],
  },
];

const IGNORED =
  /^(docs\/|\.github\/|scripts\/|deploy\/|\.metrics\/|\.screenshots\/|e2e\/|release-notes\/|.*\.md$|CHANGELOG\.md$|pnpm-lock\.yaml$)/;

/**
 * @param {{ changedPaths: string[], allScenarios: string[] }} input
 * @returns {{ scenarios: string[], reasons: Record<string, string[]>, unmapped: string[], broad: boolean }}
 */
export function selectScreenshotScenarios({ changedPaths, allScenarios }) {
  const picked = new Set();
  const reasons = {};
  const unmapped = [];
  let broad = false;
  const add = (name, why) => {
    if (!allScenarios.includes(name)) return;
    picked.add(name);
    if (!reasons[name]) reasons[name] = [];
    reasons[name].push(why);
  };
  for (const raw of changedPaths ?? []) {
    const p = String(raw).trim().replace(/^\.\//, '');
    if (!p || IGNORED.test(p)) continue;
    let matched = false;
    for (const rule of RULES) {
      if (!rule.test.test(p)) continue;
      matched = true;
      if (rule.broad) broad = true;
      for (const s of rule.scenarios) add(s, `${rule.name}: ${p}`);
    }
    if (!matched && p.startsWith('apps/web/src/')) unmapped.push(p);
  }
  const scenarios = allScenarios.filter((s) => picked.has(s));
  return { scenarios, reasons, unmapped, broad };
}
