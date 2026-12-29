/**
 * 提交守卫的纯函数库（scripts/git-hooks/commit-msg 调用）：
 *   - Conventional Commits 校验
 *   - 一个提交只允许引用一张任务卡
 *   - 截图 / 记忆目录 / 构建缓存 / 环境文件不得入库
 *   - deploy/ 只在 chore(release) 提交里变更
 * 规则见 docs/architecture/agent-governance-review.md T0-4 / T1-3。
 */

/** 协议 / schema / 状态机文件：feat 改动这些路径时必须引用一篇已提交的 ADR */
export const PROTECTED_PATHS = [
  /^packages\/db\/src\/server\.ts$/,
  /^packages\/db\/src\/local\.ts$/,
  /^packages\/core\/src\/schemas\.ts$/,
  /^apps\/worker\/migrations\//,
  /^packages\/sync\/src\/(engine|apply|outbox)\.ts$/,
];
const ADR_FILE = /^docs\/adr\/(\d{4})-[^/]+\.md$/;

/** 需要提交归因的类型：必须带任务卡号或 [S] 快线标记（治理方案 F1） */
const ATTRIBUTED_TYPES = new Set(['feat', 'fix', 'perf', 'refactor']);
const S_MARKER = /\[S\]/;

/** A2 决策门路径：改动这些文件需在提交信息里带「A2-approved: <批准说明>」（治理方案 G2） */
export const A2_PATHS = [/^scripts\/verify\//, /^docs\/spec\//];
const A2_APPROVAL = /A2-approved[:：]\s*\S/;

/** 从提交信息里提取 ADR 编号（去重、升序） */
export function extractAdrIds(message) {
  const ids = new Set();
  for (const m of String(message).matchAll(/\bADR-(\d{4})\b/g)) ids.add(Number(m[1]));
  return [...ids].sort((a, b) => a - b);
}

const CONVENTIONAL = /^(feat|fix|docs|style|refactor|perf|test|build|chore|ci|revert)(\([^)]+\))?!?: .+/;
const FORBIDDEN_PATHS = [
  { re: /^\.screenshots\//, why: '截图不入库（视觉证据放 PR 描述或 Release 资产）' },
  { re: /^\.workbuddy(-ai)?\//, why: 'Agent 会话记忆不入库' },
  { re: /(^|\/)\.env(\.|$)/, why: '环境变量文件不入库' },
  { re: /\.tsbuildinfo$/, why: 'TypeScript 增量缓存不入库' },
  { re: /^(test-results|playwright-report)\//, why: 'Playwright 产物不入库' },
];

/** 提取提交信息里的任务卡号（去重、升序） */
export function extractCardIds(message) {
  const ids = new Set();
  for (const m of message.matchAll(/\bM\d+-\d+\b/g)) ids.add(m[0]);
  return [...ids].sort();
}

/** 解析 Conventional Commits 头行 */
export function parseHeader(message) {
  const first = (message ?? '').split('\n').find((l) => l.trim().length > 0) ?? '';
  const m = CONVENTIONAL.exec(first.trim());
  if (!m) return { ok: false, first, type: null, isRelease: false };
  return { ok: true, first, type: m[1], isRelease: m[1] === 'chore' && /^chore\(release\)/.test(first) };
}

/** 是否为文档 / 快照类路径（不计入代码改动统计） */
export function isDocLike(path) {
  return (
    path.startsWith('docs/') ||
    path.endsWith('.md') ||
    path.startsWith('e2e/') && path.includes('-snapshots/') ||
    path === 'pnpm-lock.yaml'
  );
}

/**
 * 评估一次提交（纯函数）。
 * @param {{ message: string, files: Array<{ path: string, status: string, additions: number, deletions: number }> }} input
 * @returns {{ ok: boolean, errors: string[], stats: { files: number, lines: number, deleted: number } }}
 */
const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/i;
const NO_TEST_NOTE = /(?:无需回归|no-test)\s*[:：]\s*\S/i;

/** 回归测试文件：单测（*.test.* / *.spec.*）或 e2e 下任何非配置 JS/TS 文件 */
export function isTestPath(path) {
  return TEST_FILE.test(path) || /^e2e\/(?!.*(?:config|fixtures?)\.[cm]?[jt]sx?$).*\.[cm]?[jt]sx?$/.test(path);
}

const FORMATTABLE = /\.[cm]?[jt]sx?$|\.(?:json|css|html|md|ya?ml)$/i;

/** 暂存改动里可交给 Prettier 检查的文件（排除删除；忽略规则交给 Prettier 的 .prettierignore） */
export function formattableFiles(files) {
  return files.filter((f) => f.status !== 'D' && FORMATTABLE.test(f.path)).map((f) => f.path);
}

export function evaluateCommit({ message, files, headAdrs = [] }) {
  const errors = [];
  const header = parseHeader(message);
  if (!/^(Merge |Revert )/.test(header.first) && !header.ok) {
    errors.push(`提交信息不符合 Conventional Commits：${header.first || '（空）'}（例：feat(web): 一句话）`);
  }

  const cardIds = extractCardIds(header.first);
  if (cardIds.length > 1) {
    errors.push(`一个提交只允许一张任务卡（当前引用 ${cardIds.join('、')}）；请拆成多个提交`);
  }
  if (ATTRIBUTED_TYPES.has(header.type) && cardIds.length === 0 && !S_MARKER.test(header.first)) {
    errors.push(`${header.type} 提交需带任务卡号（如 M157-01）或 [S] 快线标记：${header.first}（S 快线仅限 ≤ 3 文件且 ≤ 100 行的可逆小改）`);
  }
  if (header.type === 'fix') {
    const hasTest = files.some((f) => f.status !== 'D' && isTestPath(f.path));
    if (!hasTest && !NO_TEST_NOTE.test(message)) {
      errors.push(
        `fix 提交需带回归测试改动（*.test.* / *.spec.* / e2e）或在提交信息写明「无需回归: <原因>」：${header.first}`,
      );
    }
  }
  const a2Touched = files.filter((f) => A2_PATHS.some((re) => re.test(f.path)));
  if (a2Touched.length > 0 && !A2_APPROVAL.test(message)) {
    errors.push(
      `改动 A2 决策门路径（${a2Touched.map((f) => f.path).join('、')}）需在提交信息里写明「A2-approved: <批准说明>」（预算 / 阈值 / 规格只能由人拍板）`,
    );
  }

  for (const f of files) {
    for (const rule of FORBIDDEN_PATHS) {
      if (f.status !== 'D' && rule.re.test(f.path)) errors.push(`${f.path}：${rule.why}`);
    }
    if (f.status !== 'D' && f.path.startsWith('deploy/') && !header.isRelease) {
      errors.push(`${f.path}：deploy/ 是生成物，只在 chore(release) 提交里变更（用 pnpm selfhost:bundle 或 pnpm release 刷新）`);
    }
  }

  // ADR 时序：新 ADR 必须独立提交；引用 ADR-N 时必须已在 HEAD（即先于本次实现提交），但本次新增的 ADR 自身可在说明里写编号
  const headSet = new Set(headAdrs.map(Number));
  // 只有 HEAD 里还不存在的 ADR 编号才算「新 ADR」；修改已有 ADR（如修链接）不算
  const newAdrFiles = files.filter((f) => {
    if (f.status === 'D') return false;
    const m = ADR_FILE.exec(f.path);
    return Boolean(m) && !headSet.has(Number(m[1]));
  });
  const newAdrIds = new Set(newAdrFiles.map((f) => Number(ADR_FILE.exec(f.path)?.[1])).filter(Boolean));
  const messageAdrs = extractAdrIds(message);
  for (const n of messageAdrs) {
    if (!headSet.has(n) && !newAdrIds.has(n)) {
      errors.push(`ADR-${String(n).padStart(4, '0')} 不在 HEAD 中：ADR 必须先于实现单独提交（docs(adr): ${String(n).padStart(4, '0')} 标题）`);
    }
  }
  const counted = files.filter((f) => f.status !== 'D' && !isDocLike(f.path) && !f.path.startsWith('deploy/'));
  if (newAdrFiles.length > 0 && counted.length > 0) {
    errors.push(`新 ADR（${newAdrFiles.map((f) => f.path).join('、')}）必须独立提交，不要与代码改动同 commit`);
  }
  if (header.type === 'feat') {
    const touched = files.filter((f) => f.status !== 'D' && PROTECTED_PATHS.some((re) => re.test(f.path)));
    if (touched.length > 0 && messageAdrs.length === 0) {
      errors.push(`改动协议 / schema / 状态机（${touched.map((f) => f.path).join('、')}）的 feat 必须在提交信息里引用已提交的 ADR（如 ADR-0038）`);
    }
  }
  const lines = counted.reduce((n, f) => n + f.additions + f.deletions, 0);
  const deleted = files.filter((f) => f.status === 'D').length;
  return { ok: errors.length === 0, errors, stats: { files: counted.length, lines, deleted } };
}

/** 解析 `git diff --cached --numstat` 与 `--name-status` 为 files 数组 */
export function parseStagedChanges(numstat, nameStatus) {
  const statusByPath = new Map();
  for (const line of nameStatus.split('\n')) {
    if (!line.trim()) continue;
    const parts = line.split('\t');
    const status = parts[0]?.[0] ?? 'M';
    const path = parts[parts.length - 1] ?? '';
    if (path) statusByPath.set(path, status);
  }
  const files = [];
  for (const line of numstat.split('\n')) {
    if (!line.trim()) continue;
    const parts = line.split('\t');
    if (parts.length < 3) continue;
    const additions = parts[0] === '-' ? 0 : Number(parts[0]) || 0;
    const deletions = parts[1] === '-' ? 0 : Number(parts[1]) || 0;
    const path = parts.slice(2).join('\t');
    files.push({ path, status: statusByPath.get(path) ?? 'M', additions, deletions });
  }
  return files;
}
