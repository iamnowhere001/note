/**
 * 质量门按改动裁剪（pnpm verify:scoped / verify-parallel --scope auto）纯函数库：
 * 由 git diff 的文件列表决定 pnpm verify 的哪些步骤与本次改动无关、可以跳过。
 * 规则保守：空 diff、根配置 / 未映射路径一律全量；verify:guards 永远跑。
 * 规则见 docs/architecture/task-execution-flow.md §3。
 */

/** 全量步骤（顺序即执行清单；verify-parallel.mjs 按此名映射到实际命令） */
export const ALL_STEPS = [
  'verify:guards',
  'test:selfhost',
  'test:release',
  'test:verify',
  'test:close-card',
  'test:hooks',
  'test:metrics',
  'test:docs-facts',
  'check',
  'test:sync',
  'test:contract',
  'test:desktop',
  'build',
  'test:coverage',
  'verify:budget',
];

/** 步骤 → 触发它的改动路径（命中任一即运行该步） */
const RULES = {
  'test:selfhost': [/^scripts\/(selfhost|recovery-owner|backup-restore|gh-auth)/],
  'test:release': [/^scripts\/(release|windows-release)/],
  'test:verify': [/^scripts\/verify\//, /^scripts\/verify-(parallel|full|scope)/],
  'test:close-card': [/^scripts\/(close-card|deviation-ledger)/],
  'test:hooks': [/^scripts\/(git-hooks|hooks-install|format-changed)/],
  'test:metrics': [/^scripts\/(metrics|cost-ledger|deviation-ledger)/],
  'test:docs-facts': [/^scripts\/verify\/docs-facts/, /^scripts\/docs-budget/, /^docs\//, /\.md$/],
  check: [/\.(ts|tsx|js|jsx|mjs|cjs|json|css|html|astro)$/],
  'test:sync': [/^packages\/(sync|core|db|local-db)\//, /^apps\/worker\//],
  'test:contract': [/^packages\/(local-db|core|db)\//],
  'test:desktop': [/^apps\/desktop\//, /^packages\/local-db\//],
  build: [/^apps\/(web|site|worker|desktop)\//, /^packages\//],
  'test:coverage': [/^packages\/core\//, /^apps\/web\/src\/domain\//],
  'verify:budget': [/^apps\/web\//, /^packages\//],
};

/** 不参与质量门判定的路径（生成物 / 产物 / E2E 单独跑 / 文档之外的元数据） */
const IGNORED =
  /^(\.metrics\/|\.screenshots\/|\.workbuddy-ai\/|test-results\/|playwright-report\/|deploy\/|release-notes\/|e2e\/|\.github\/|\.vscode\/|\.quiet\/)/;

/** 根配置 / 依赖清单：改动可能影响全部步骤 → 一律全量 */
const FORCE_FULL =
  /^(package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|turbo\.json|tsconfig[^/]*\.json|\.prettierrc[^/]*|oxlint[^/]*|vitest[^/]*|wrangler[^/]*\.toml|playwright[^/]*)/;

/**
 * @param {{ changedPaths: string[] }} input
 * @returns {{ steps: string[], skipped: Record<string, string>, forceFull: boolean, reason: string, unmapped: string[] }}
 */
export function selectVerifyScope({ changedPaths }) {
  const paths = (changedPaths ?? []).map((p) => String(p).trim().replace(/^\.\//, '')).filter(Boolean);
  const empty = paths.length === 0;
  const triggered = new Set();
  const unmapped = [];
  for (const p of paths) {
    if (IGNORED.test(p)) continue;
    if (FORCE_FULL.test(p)) {
      unmapped.push(p);
      continue;
    }
    let matched = false;
    for (const [step, patterns] of Object.entries(RULES)) {
      if (patterns.some((re) => re.test(p))) {
        triggered.add(step);
        matched = true;
      }
    }
    if (!matched) unmapped.push(p);
  }
  const forceFull = empty || unmapped.length > 0;
  const steps = forceFull ? [...ALL_STEPS] : ALL_STEPS.filter((s) => s === 'verify:guards' || triggered.has(s));
  const skipped = forceFull
    ? {}
    : Object.fromEntries(ALL_STEPS.filter((s) => !steps.includes(s)).map((s) => [s, '与本次改动无关']));
  const reason = empty
    ? '未检测到改动（diff 为空）→ 全量'
    : unmapped.length > 0
      ? `根配置 / 未映射路径 → 全量：${unmapped.join('、')}`
      : '';
  return { steps, skipped, forceFull, reason, unmapped };
}
