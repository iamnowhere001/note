/**
 * E2E 受影响用例选择（E2）纯函数库：由 git diff 的文件列表，映射到受影响的 E2E spec 名称。
 * 规则保守：共享层（design / core / sync / api / store）标 broad 并建议补跑全量；未映射源码给提示。
 */
export const SMOKE_SPECS = ['critical-path.spec.ts', 'a11y.spec.ts'];

const RULES = [
  {
    name: 'docs',
    test: /^(apps\/web\/src\/domain\/(docs|text)\/|apps\/web\/src\/(design\/docsCopy|views\/DocsView))/,
    specs: ['docs-*.spec.ts', 'experience.spec.ts', 'rich-editor.spec.ts'],
  },
  {
    name: 'ai',
    test: /^(apps\/web\/src\/domain\/ai\/|apps\/web\/src\/design\/(llmCopy|llmPlaygroundCopy|llmControlCopy|annotationCopy|smartCopy)\.ts)/,
    specs: [
      'llm-*.spec.ts',
      'docs-ai-*.spec.ts',
      'settings-llm*.spec.ts',
      'settings-smart.spec.ts',
      'llm-stop.spec.ts',
    ],
  },
  {
    name: 'review',
    test: /^(apps\/web\/src\/domain\/(review|recall)\/|apps\/web\/src\/views\/(ReviewView|WeeklyView|OnThisDayView|RandomView|StatsView))/,
    specs: ['weekly*.spec.ts', 'stats.spec.ts', 'experience.spec.ts'],
  },
  {
    name: 'learn',
    test: /^(apps\/web\/src\/domain\/(learn|tools)\/|apps\/web\/src\/design\/learn)/,
    specs: ['learn.spec.ts', 'tools.spec.ts'],
  },
  {
    name: 'map',
    test: /^(apps\/web\/src\/domain\/map\/|apps\/web\/src\/views\/(CognitiveMapView|RelatedDialog)|apps\/web\/src\/design\/mapCopy)/,
    specs: ['map*.spec.ts', 'related-dialog.spec.ts'],
  },
  {
    name: 'walk',
    test: /^(apps\/web\/src\/domain\/walk\/|apps\/web\/src\/design\/walkCopy)/,
    specs: ['walk.spec.ts'],
  },
  {
    name: 'search-tags',
    test: /^(apps\/web\/src\/domain\/(search|tags)\/|apps\/web\/src\/views\/(TagView|TopicView)|apps\/web\/src\/design\/(categoryCopy|tagDeleteCopy))/,
    specs: ['search-docs.spec.ts', 'tag-sort.spec.ts', 'category-filter.spec.ts', 'ux-search-recent.spec.ts'],
  },
  {
    name: 'transfer',
    test: /^(apps\/web\/src\/domain\/transfer\/|apps\/web\/src\/design\/transferCopy)/,
    specs: ['docs-export.spec.ts', 'docs-import.spec.ts', 'docs-assets.spec.ts'],
  },
  {
    name: 'settings',
    test: /^(apps\/web\/src\/views\/SettingsView|apps\/web\/src\/components\/settings\/|apps\/web\/src\/design\/settingsCopy|apps\/web\/src\/domain\/prefs\/)/,
    specs: [
      'settings-*.spec.ts',
      'account-security.spec.ts',
      'shortcuts.spec.ts',
      'trash.spec.ts',
      'docs-tree.spec.ts',
    ],
  },
  {
    name: 'notes',
    test: /^(apps\/web\/src\/domain\/notes\/|apps\/web\/src\/views\/HomeView|apps\/web\/src\/design\/(copy|homeCopy|trashCopy|composerCopy)\.ts)/,
    specs: [
      'experience.spec.ts',
      'rich-editor.spec.ts',
      'home-*.spec.ts',
      'trash.spec.ts',
      'category-filter.spec.ts',
      'tag-sort.spec.ts',
      'ux-*.spec.ts',
    ],
  },
  {
    name: 'shared-broad',
    test: /^(apps\/web\/src\/(design\/|app\/|api\/|store\/|styles\/)|packages\/(core|sync|local-db)\/|apps\/worker\/)/,
    specs: ['experience.spec.ts', 'visual.spec.ts', 'sync-simplify.spec.ts', 'cross-browser.spec.ts'],
    broad: true,
  },
];

const IGNORED =
  /^(docs\/|\.github\/|scripts\/|deploy\/|\.metrics\/|.*\.md$|pnpm-lock\.yaml$|CHANGELOG\.md$|e2e\/.*-snapshots\/)/;
const SPEC = /^e2e\/([^/]+\.spec\.ts)$/;

function globToRe(glob) {
  return new RegExp('^' + glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
}

/**
 * @param {{ changedPaths: string[], allSpecs: string[] }} input
 * @returns {{ specs: string[], reasons: Record<string, string[]>, unmapped: string[], broad: boolean }}
 */
export function selectAffectedSpecs({ changedPaths, allSpecs }) {
  const picked = new Map();
  const reasons = {};
  const unmapped = [];
  let broad = false;
  const add = (spec, why) => {
    if (!allSpecs.includes(spec)) return;
    if (!picked.has(spec)) picked.set(spec, []);
    picked.get(spec).push(why);
  };
  for (const path of changedPaths) {
    const spec = SPEC.exec(path)?.[1];
    if (spec) {
      add(spec, `改动 ${path}`);
      continue;
    }
    if (IGNORED.test(path)) continue;
    let matched = false;
    for (const rule of RULES) {
      if (!rule.test.test(path)) continue;
      matched = true;
      if (rule.broad) broad = true;
      for (const pattern of rule.specs) {
        const re = globToRe(pattern);
        for (const s of allSpecs) if (re.test(s)) add(s, `${rule.name}: ${path}`);
      }
    }
    if (!matched && /^(apps|packages)\//.test(path)) unmapped.push(path);
  }
  for (const s of SMOKE_SPECS) add(s, '冒烟');
  const specs = [...picked.keys()].sort();
  for (const s of specs) reasons[s] = [...new Set(picked.get(s))];
  return { specs, reasons, unmapped, broad };
}
