import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateCommit, extractCardIds, formattableFiles, parseHeader, parseStagedChanges } from './git-hooks-lib.mjs';

const file = (path, additions = 10, deletions = 0, status = 'M') => ({ path, status, additions, deletions });

test('extractCardIds 去重并忽略非卡号数字', () => {
  assert.deepEqual(extractCardIds('feat: 同步（M60-01~M60-03）'), ['M60-01', 'M60-03']);
  assert.deepEqual(extractCardIds('chore: 无卡号 v0.1.5'), []);
});

test('parseHeader 校验 Conventional Commits 并识别发版提交', () => {
  assert.equal(parseHeader('feat(web): 新页面\n\n正文').type, 'feat');
  assert.equal(parseHeader('feat: 缺少作用域也允许').ok, true);
  assert.equal(parseHeader('随便写一句').ok, false);
  assert.equal(parseHeader('chore(release): v0.1.6').isRelease, true);
  assert.equal(parseHeader('chore: 普通杂务').isRelease, false);
});

test('一个提交引用两张任务卡被拦截', () => {
  const r = evaluateCommit({ message: 'feat: 同时做两件事（M60-01、M60-02）', files: [file('apps/web/src/a.ts')] });
  assert.equal(r.ok, false);
  assert.match(r.errors.join('\n'), /只允许一张任务卡/);
});

test('截图 / 记忆目录 / 环境文件 / 构建缓存不得入库', () => {
  const files = [
    file('.screenshots/m1/a.png'),
    file('.workbuddy-ai/memory/2026-12-23.md'),
    file('.workbuddy/memory/x.md'),
    file('.env.selfhost'),
    file('apps/web/tsconfig.tsbuildinfo'),
  ];
  const r = evaluateCommit({ message: 'chore: 清理', files });
  assert.equal(r.errors.length, 5);
  assert.match(r.errors.join('\n'), /截图不入库/);
  assert.match(r.errors.join('\n'), /会话记忆不入库/);
});

test('deploy/ 只在 chore(release) 提交里变更', () => {
  const files = [file('deploy/web/index.html')];
  const normal = evaluateCommit({ message: 'feat: 新功能（M10-01）', files });
  assert.match(normal.errors.join('\n'), /deploy\/ 是生成物/);
  const release = evaluateCommit({ message: 'chore(release): v0.1.6', files });
  assert.equal(release.ok, true);
});

test('不限制单提交的改动规模，仅统计有效文件 / 行数', () => {
  const big = Array.from({ length: 31 }, (_, i) => file(`apps/web/src/f${i}.ts`, 10));
  const r = evaluateCommit({ message: 'feat: 大改动（M10-01）', files: big });
  assert.equal(r.ok, true);
  assert.deepEqual(r.stats, { files: 31, lines: 310, deleted: 0 });

  const lines = evaluateCommit({ message: 'feat: 行数很多（M10-01）', files: [file('apps/web/src/a.ts', 12000, 9000)] });
  assert.equal(lines.ok, true);
  assert.deepEqual(lines.stats, { files: 1, lines: 21000, deleted: 0 });

  const exempt = evaluateCommit({
    message: 'docs: 归档任务卡',
    files: [
      ...Array.from({ length: 100 }, (_, i) => file(`docs/tasks/archive/M${i}.md`, 50)),
      file('e2e/visual.spec.ts-snapshots/a.png', 0, 0, 'A'),
      ...Array.from({ length: 200 }, (_, i) => file(`.screenshots/x${i}.png`, 0, 0, 'D')),
    ],
  });
  assert.equal(exempt.ok, true);
  assert.equal(exempt.stats.files, 0);
  assert.equal(exempt.stats.deleted, 200);
});

test('parseStagedChanges 解析 numstat 与 name-status（含删除与重命名）', () => {
  const numstat = '10\t2\tapps/web/src/a.ts\n-\t-\t.screenshots/a.png\n0\t30\tdocs/tasks/M1-01.md\n';
  const nameStatus = 'M\tapps/web/src/a.ts\nA\t.screenshots/a.png\nD\tdocs/tasks/M1-01.md\n';
  const files = parseStagedChanges(numstat, nameStatus);
  assert.equal(files.length, 3);
  assert.deepEqual(files[0], { path: 'apps/web/src/a.ts', status: 'M', additions: 10, deletions: 2 });
  assert.equal(files[1].status, 'A');
  assert.equal(files[2].status, 'D');
});

test('新 ADR 必须独立提交，不能与代码同 commit', () => {
  const files = [
    { path: 'docs/adr/0038-doc-model.md', status: 'A', additions: 30, deletions: 0 },
    { path: 'apps/web/src/domain/docs/model.ts', status: 'A', additions: 100, deletions: 0 },
  ];
  const r = evaluateCommit({ message: 'feat(docs): 文档模型（M10-01，ADR-0038）', files, headAdrs: [] });
  assert.equal(r.ok, false);
  assert.match(r.errors.join('\n'), /必须独立提交/);
});

test('新 ADR 的独立提交可在说明里写自己的 ADR 编号，不计入「不在 HEAD」误报', () => {
  const files = [
    { path: 'docs/adr/0049-doc-model.md', status: 'A', additions: 30, deletions: 0 },
    { path: 'docs/adr/0012-personal-api-token-and-capture.md', status: 'M', additions: 1, deletions: 1 },
  ];
  const r = evaluateCommit({ message: 'docs(adr): ADR-0049 文档模型', files, headAdrs: [48] });
  assert.equal(r.ok, true);
});

test('引用 ADR-N 时该 ADR 必须已在 HEAD（先于实现提交）', () => {
  const files = [{ path: 'apps/web/src/a.ts', status: 'M', additions: 5, deletions: 0 }];
  const missing = evaluateCommit({ message: 'feat: 实现（M10-01，ADR-0038）', files, headAdrs: [37] });
  assert.match(missing.errors.join('\n'), /ADR-0038 不在 HEAD/);
  const ok = evaluateCommit({ message: 'feat: 实现（M10-01，ADR-0038）', files, headAdrs: [37, 38] });
  assert.equal(ok.ok, true);
});

test('改协议 / schema / 状态机的 feat 必须引用已提交的 ADR', () => {
  const files = [{ path: 'packages/sync/src/engine.ts', status: 'M', additions: 20, deletions: 3 }];
  const noAdr = evaluateCommit({ message: 'feat: 改同步状态机（M10-01）', files, headAdrs: [37] });
  assert.match(noAdr.errors.join('\n'), /必须在提交信息里引用已提交的 ADR/);
  const withAdr = evaluateCommit({ message: 'feat: 改同步状态机（M10-01，ADR-0037）', files, headAdrs: [37] });
  assert.equal(withAdr.ok, true);
  const fix = evaluateCommit({ message: 'fix: 修同步状态机（M10-01）\n\n无需回归：仅内部路由调整', files, headAdrs: [37] });
  assert.equal(fix.ok, true, 'fix 不强制引用 ADR');
});

test('feat / fix / perf / refactor 提交需带卡号或 [S] 快线标记', () => {
  const files = [file('apps/web/src/a.ts')];
  for (const type of ['feat', 'fix', 'perf', 'refactor']) {
    const bare = evaluateCommit({ message: `${type}: 无卡无标记`, files });
    assert.equal(bare.ok, false, `${type} 无卡号应被拦截`);
    assert.match(bare.errors.join('\n'), /任务卡号.*或 \[S\]/);
    const note = type === 'fix' ? '\n\n无需回归：仅测试夹具' : '';
    const card = evaluateCommit({ message: `${type}(web): 带卡号（M157-01）${note}`, files });
    assert.equal(card.ok, true, `${type} 带卡号应放行`);
    const s = evaluateCommit({ message: `${type}(web): [S] 快线小改${note}`, files });
    assert.equal(s.ok, true, `${type} 带 [S] 应放行`);
  }
  assert.equal(evaluateCommit({ message: 'docs: 更新文档', files: [file('docs/README.md')] }).ok, true);
  assert.equal(evaluateCommit({ message: 'chore: 收尾杂务', files }).ok, true);
  assert.equal(evaluateCommit({ message: 'test: 补用例', files }).ok, true);
});

test('改动 scripts/verify/* 或 docs/spec/* 需在提交信息带 A2-approved 痕迹', () => {
  const verifyFile = [file('scripts/verify/docs-facts-lib.mjs', 3, 1)];
  const denied = evaluateCommit({ message: 'fix: 调整阈值（M160-01）', files: verifyFile });
  assert.equal(denied.ok, false);
  assert.match(denied.errors.join('\n'), /A2-approved/);
  const approved = evaluateCommit({ message: 'fix: 调整阈值（M160-01）\n\n无需回归: 守卫规则单测已同步覆盖\nA2-approved: 用户 2026-12-29 批准', files: verifyFile });
  assert.equal(approved.ok, true);

  const specFile = [file('docs/spec/Note-产品与技术方案-v3.0.md', 2, 2)];
  const specDenied = evaluateCommit({ message: 'docs: 改规格（M160-01）', files: specFile });
  assert.match(specDenied.errors.join('\n'), /A2-approved/);
  const specOk = evaluateCommit({ message: 'docs: 改规格（M160-01）\n\nA2-approved: 用户批准', files: specFile });
  assert.equal(specOk.ok, true);

  const other = evaluateCommit({ message: 'docs: 改其他文档（M160-01）', files: [file('docs/README.md')] });
  assert.equal(other.ok, true);
});

test('修改已有 ADR 不算新 ADR，可随文档提交放行；HEAD 中不存在的新 ADR 仍须独立提交', () => {
  const modified = evaluateCommit({
    message: 'docs: 归档后修正 ADR 链接（M160-01）',
    files: [file('docs/adr/0039-recall-events-and-review-feedback.md', 1, 1), file('docs/README.md', 2, 1)],
    headAdrs: [39],
  });
  assert.equal(modified.ok, true);
  const fresh = evaluateCommit({
    message: 'docs: 新增 ADR（ADR-0040）',
    files: [file('docs/adr/0040-new.md'), file('apps/web/src/a.ts')],
    headAdrs: [39],
  });
  assert.match(fresh.errors.join('\n'), /必须独立提交/);
});

test('fix 提交需带回归测试改动或写明「无需回归: 原因」', () => {
  const src = [file('apps/web/src/a.ts')];
  const bare = evaluateCommit({ message: 'fix(web): 修一个 bug（M162-01）', files: src });
  assert.equal(bare.ok, false);
  assert.match(bare.errors.join('\n'), /无需回归/);
  const withTest = evaluateCommit({ message: 'fix(web): 修一个 bug（M162-01）', files: [...src, file('apps/web/src/a.test.ts')] });
  assert.equal(withTest.ok, true);
  const withSpec = evaluateCommit({ message: 'fix(web): 修一个 bug（M162-01）', files: [...src, file('e2e/a.spec.ts')] });
  assert.equal(withSpec.ok, true);
  const explained = evaluateCommit({ message: 'fix(web): 改文案（M162-01）\n\n无需回归: 仅文案', files: src });
  assert.equal(explained.ok, true);
  const sBare = evaluateCommit({ message: 'fix(web): [S] 改错字', files: src });
  assert.equal(sBare.ok, false, 'S 快线 fix 同样要回归测试或说明');
  const sExplained = evaluateCommit({ message: 'fix(web): [S] 改错字\n\n无需回归: 仅文案', files: src });
  assert.equal(sExplained.ok, true);
});

test('formattableFiles 只保留存在且可格式化的改动文件', () => {
  const files = [
    { path: 'scripts/a.ts', status: 'M' },
    { path: 'scripts/b.md', status: 'D' },
    { path: 'scripts/c.json', status: 'A' },
    { path: 'docs/x.md', status: 'M' },
    { path: 'apps/desktop/src-tauri/src/a.rs', status: 'M' },
    { path: 'e2e/a.spec.tsx', status: 'M' },
    { path: 'apps/web/src/style.css', status: 'A' },
  ];
  assert.deepEqual(formattableFiles(files), ['scripts/a.ts', 'scripts/c.json', 'docs/x.md', 'e2e/a.spec.tsx', 'apps/web/src/style.css']);
});
