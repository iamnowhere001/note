import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateCommit, extractCardIds, parseHeader, parseStagedChanges } from './git-hooks-lib.mjs';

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
  const normal = evaluateCommit({ message: 'feat: 新功能', files });
  assert.match(normal.errors.join('\n'), /deploy\/ 是生成物/);
  const release = evaluateCommit({ message: 'chore(release): v0.1.6', files });
  assert.equal(release.ok, true);
});

test('有效改动规模上限：15 文件 / 800 行，文档、快照、生成物与删除不计', () => {
  const big = Array.from({ length: 16 }, (_, i) => file(`apps/web/src/f${i}.ts`, 10));
  const r = evaluateCommit({ message: 'feat: 大改动', files: big });
  assert.match(r.errors.join('\n'), /16 个文件 > 15/);

  const lines = evaluateCommit({ message: 'feat: 行数过多', files: [file('apps/web/src/a.ts', 500, 400)] });
  assert.match(lines.errors.join('\n'), /900 行 > 800/);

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
